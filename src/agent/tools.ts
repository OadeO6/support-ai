import type { AgentTool, AgentToolResult } from '@earendil-works/pi-agent-core';
import { arr, bool, int, obj, oneOf, opt, str, type Static } from '@earendil-works/pi-schema';
import type { Board, IssuePatch } from '../board/index.ts';
import type { Interface, Interfaces } from '../interfaces/index.ts';
import { MEMORY_KINDS, type Knowledge } from '../knowledge/index.ts';
import type { ProjectPeople } from '../projects/index.ts';
import type { Media } from '../media/index.ts';
import { Refused, type Change } from '../shared/change.ts';
import { afterQuietHours, duration, shortTime, validTimeZone, type Clock } from '../shared/time.ts';
import { SETTLED, type WakeUps } from '../wakeups/index.ts';
import { issueView, messageLine, pdfText, plain, type Looks } from './view.ts';

export type Links = { add(messageId: string, issue: number): void; of(messageId: string): number[] };

/** Everything one run of the agent may touch. It is built for one project and one chat, so a run can't reach another project. */
export type RunContext = {
  project: string;
  chat: Interface;
  interfaces: Interfaces;
  board: Board;
  knowledge: Knowledge;
  people: ProjectPeople;
  wakeups: WakeUps;
  clock: Clock;
  media: Media;
  links: Links;
  look: Looks;
  /** Wake-ups and other events that started this run, as valid sources. */
  events: Set<string>;
  seesImages: () => boolean;
};

const MAX_MESSAGES = 5;
const text = (value: string): AgentToolResult => ({ content: [{ type: 'text', text: value }], details: undefined });

const because = str({ description: 'The ID of the rule, lesson or playbook you are acting on, such as "S2" or "L7". Use "request" when a team member asked for exactly this, or "judgement" when nothing covers it.' });
const source = str({ description: 'What this rests on: the message ID, such as "m870". For a reaction, the message and the person: "m870/p2". When only a wake-up led to it, its ID, such as "w5".' });
const issueNumber = int({ minimum: 1, description: 'The issue number' });
const memoryItems = arr(obj({
  kind: oneOf([...MEMORY_KINDS], { description: 'need: missing detail. have: known detail. conflict: things that disagree. ruling: a decision and who made it. tried: attempted and the result. person: how to treat them. ref: another issue or lesson. next: what should happen next. cause and fix: once solved.' }),
  key: opt(str({ description: 'Required for need, have and ref. A short name such as "payment_ref", or for ref what it points to, such as "#31" or "L7".' })),
  text: str({ description: 'Short and complete. For ref, why it matters.' }),
  claim: opt(bool({ description: 'True if only someone\'s word' })),
  team: opt(bool({ description: 'True if submitters must not hear it' })),
}));

export function issueText(run: Pick<RunContext, 'board' | 'knowledge' | 'people' | 'look'>, number: number): string {
  const issue = run.board.get(number);
  if (!issue) throw new Refused(`There is no issue #${number}.`);
  return issueView({
    issue, memory: run.knowledge.memory(number), log: run.board.log(number), notes: run.board.notes(number), files: run.board.files(number),
    referredBy: run.knowledge.referring(`#${number}`), people: run.people, timeZone: run.look.timeZone,
  });
}

export function buildTools(run: RunContext): AgentTool<any>[] {
  const { project, chat, interfaces, board, knowledge, people, wakeups, clock, links, look } = run;
  let sentCount = 0;

  /** Turns the source the AI names into a change record. Whose word it is comes from the stored message, never from the AI. */
  const changeFrom = (id: string): Change => {
    if (run.events.has(id)) return { actor: { kind: 'bot' }, source: id };
    const [messageId, reactor] = id.split('/') as [string, string | undefined];
    const message = interfaces.message(project, messageId);
    if (!message) throw new Refused(`"${id}" isn't a message or wake-up you can point to. Use an ID shown in the chat.`);
    let from = message.from;
    if (reactor !== undefined) {
      const reaction = message.reactions.find((r) => r.by && (r.by.id === reactor || r.by.person?.id === reactor));
      if (!reaction) throw new Refused(`${reactor} has no reaction on ${messageId}.`);
      from = reaction.by;
    }
    return { actor: { kind: 'bot' }, source: id, ...(from?.person && { onWordOf: from.person.id }) };
  };
  const checkReason = (reason: string) => {
    const known = [...knowledge.rules(chat.slug).map((r) => r.id), ...knowledge.lessons(chat.slug).map((l) => l.id), ...knowledge.playbooks().map((p) => p.name)];
    if (reason === 'request' || reason === 'judgement' || known.includes(reason)) return;
    throw new Refused(`"${reason}" isn't one of the rules, lessons or playbooks here. Use one of: ${known.join(', ')}, request, judgement.`);
  };
  const linkSource = (id: string, issue: number, change: Change) => {
    const messageId = id.split('/')[0]!;
    const message = interfaces.message(project, messageId);
    if (!message) return;
    links.add(messageId, issue);
    if (id === messageId) for (const file of message.files) board.addFile(issue, file, change);
  };
  /** What is awaited is always worked out from the memory's open needs, so the two can't disagree. */
  const remember = (issue: number, items: Parameters<Knowledge['remember']>[1], change: Change) => {
    const { added, closed } = knowledge.remember(issue, items, change);
    if (added.length || closed.length) {
      board.record(issue, { action: 'memory', before: closed.map((i) => `${i.kind} ${i.key ?? ''} ${i.text}`), after: added.map((i) => `${i.kind} ${i.key ?? ''} ${i.text}`) }, change);
    }
    const needs = knowledge.memory(issue).filter((i) => i.kind === 'need').map((i) => i.text).join(', ') || null;
    const current = board.get(issue)!;
    if (current.waitingFor !== needs && (current.status === 'new' || current.status === 'in_progress')) board.update(issue, { waitingFor: needs }, change);
  };
  const chatBySlug = (slug: string | undefined): Interface => {
    if (slug === undefined || slug === chat.slug) return chat;
    const found = interfaces.list(project).find((c) => c.slug === slug);
    if (!found) throw new Refused(`There is no registered chat "${slug}". Registered: ${interfaces.list(project).map((c) => c.slug).join(', ')}.`);
    return found;
  };

  function tool<S extends object>(name: string, description: string, parameters: S, execute: (args: Static<S>) => Promise<AgentToolResult | string> | AgentToolResult | string): AgentTool<any> {
    return {
      name, label: name, description, parameters,
      async execute(_id: string, args: Static<S>) {
        try {
          const result = await execute(args);
          return typeof result === 'string' ? text(result) : result;
        } catch (error) {
          if (error instanceof Refused) throw error;
          console.error(`tool ${name} failed`, error);
          throw new Error('That failed because of a technical problem, not because of what you asked.');
        }
      },
    } as AgentTool<any>;
  }

  return [
    tool('search', 'Search past and current issues, their memories and old messages. Use it before opening an issue, to find duplicates and similar cases.',
      obj({ text: str({ description: 'Words to look for' }) }), ({ text: words }) => {
        const numbers = [...new Set([...board.list({ text: words }).map((i) => i.number), ...knowledge.searchMemory(words, 6)])].slice(0, 6);
        const issues = numbers.map((n) => issueText(run, n));
        const messages = interfaces.search(project, words, 8).map((m) => messageLine(m, look));
        return [`Issues:\n${issues.join('\n') || 'none'}`, `Messages:\n${messages.join('\n') || 'none'}`].join('\n\n');
      }),
    tool('open', 'Open one thing in full: an issue "#42", a message "m870" with those around it, a file "f12", a lesson "L7", or an instruction document by its path or playbook name.',
      obj({ id: str(), page: opt(int({ minimum: 1, description: 'For a PDF: show this page as an image' })) }), async ({ id, page }) => {
        if (/^#?\d+$/.test(id)) {
          const number = Number(id.replace('#', ''));
          return `${issueText(run, number)}\n\nLog:\n${board.log(number).filter((e) => e.action !== 'memory').slice(-30).map((e) => `${shortTime(e.at, look.timeZone)} ${e.action}${e.field ? ` ${e.field}` : ''}: ${plain(JSON.stringify(e.before))} → ${plain(JSON.stringify(e.after), 300)} [${e.change.source ?? ''}${e.change.onWordOf ? `, on the word of ${e.change.onWordOf}` : ''}]`).join('\n')}`;
        }
        if (/^m\d+$/.test(id)) {
          const message = interfaces.message(project, id);
          if (!message) throw new Refused(`There is no message ${id}.`);
          const around = [...interfaces.history(project, message.interfaceId, { before: id, limit: 4 }), message, ...interfaces.history(project, message.interfaceId, { after: id, limit: 4 })];
          return `In ${interfaces.get(project, message.interfaceId)?.slug ?? 'a removed chat'}:\n${around.map((m) => messageLine(m, look)).join('\n')}`;
        }
        if (/^f\d+$/.test(id)) {
          const found = await interfaces.readFile(project, id);
          if (!found) throw new Refused(`There is no file ${id}.`);
          const { file, data } = found;
          if (/^image\/(png|jpeg|webp|gif)$/.test(file.mime)) {
            if (!run.seesImages()) return `${file.name} is an image, and the AI model in use right now can't see images. Ask the person to type the details you need.`;
            return { content: [{ type: 'text', text: `${plain(file.name, 80)}:` }, { type: 'image', data: Buffer.from(data).toString('base64'), mimeType: file.mime }], details: undefined };
          }
          if (file.mime === 'application/pdf') {
            const pdf = await run.media.pdf(file.id, async () => data);
            if (!pdf) return `${plain(file.name, 80)} couldn't be read. Ask the person to send it again or type the details.`;
            if (page === undefined) return pdfText(file.id, file.name, pdf, 20_000);
            if (!run.seesImages()) return "The AI model in use right now can't see images. Use the text instead.";
            const image = await run.media.page(file.id, page, async () => data);
            if (!image) throw new Refused(`Page ${page} of ${file.id} couldn't be shown. It has ${pdf.pages} pages.`);
            return { content: [{ type: 'text', text: `${file.id} page ${page} of ${pdf.pages}:` }, { type: 'image', data: Buffer.from(image).toString('base64'), mimeType: 'image/png' }], details: undefined };
          }
          if (/^text\//.test(file.mime)) return plain(Buffer.from(data).toString('utf8'), 12_000);
          return `${file.name} (${file.mime}) is saved for the team, but you can't read this kind of file yet.`;
        }
        if (/^L\d+$/.test(id)) {
          const lesson = knowledge.lesson(id);
          if (!lesson) throw new Refused(`There is no lesson ${id}.`);
          return `${lesson.id} (${lesson.state}), from ${lesson.source}\nWhen: ${lesson.when}\nDo: ${lesson.do}\nUsed by: ${knowledge.referring(id).map((n) => `#${n}`).join(', ') || 'no open issue'}`;
        }
        const path = knowledge.playbooks().find((p) => p.name === id)?.path ?? id;
        const content = knowledge.read(path);
        if (!content) throw new Refused(`There is nothing called "${id}".`);
        return content;
      }),

    tool('create_issue', 'Put a new issue on the board. Files in the message are attached automatically. Search first, unless you already know it is new.', obj({
      source, because,
      title: str({ description: 'A few words, such as "Paid, no camp ID"' }),
      type: str({ description: 'A short reusable name for this kind of issue, such as "missing_camp_id". Reuse an existing one when it fits.' }),
      submitter: opt(str({ description: 'The ID of the person with the problem, if it is not whoever wrote the message' })),
      affected: opt(arr(str(), { description: 'Names, when one report covers several people' })),
      urgent: opt(bool()),
      needs_approval: opt(bool({ description: 'True if a past case or a rule says someone outside the team must allow it' })),
      memory: opt(memoryItems),
    }), (args) => {
      checkReason(args.because);
      const change = changeFrom(args.source);
      const message = interfaces.message(project, args.source.split('/')[0]!);
      const contact = args.submitter ? (interfaces.contact(project, args.submitter) ?? interfaces.contacts(project).find((c) => c.person?.id === args.submitter)) : message?.from;
      if (!contact) throw new Refused("Say whose issue this is: give the message they wrote as the source, or their ID as the submitter.");
      const issue = board.create({
        title: args.title, type: args.type, submitter: { id: contact.id, name: contact.name },
        affected: (args.affected ?? []).map((name) => ({ name, sorted: false })), urgent: args.urgent ?? false,
        approval: args.needs_approval ? 'needed' : 'none', interfaceId: message?.interfaceId ?? chat.id,
      }, change);
      linkSource(args.source, issue.number, change);
      if (args.memory?.length && knowledge.memory(issue.number).length === 0) remember(issue.number, { add: args.memory }, change);
      return issueText(run, issue.number);
    }),
    tool('update_issue', 'Change an issue on the board. Give only what changes. Assigning, resolving, closing, and clearing or approving the approval tag need a team member\'s message or reaction as the source.', obj({
      issue: issueNumber, source, because,
      title: opt(str()), type: opt(str()), urgent: opt(bool()),
      status: opt(oneOf(['open', 'resolved', 'closed'])),
      close_reason: opt(oneOf(['duplicate', 'withdrawn', 'not_an_issue', 'no_reply'])),
      duplicate_of: opt(int({ minimum: 1 })),
      resolution: opt(str({ description: 'What fixed it, when resolving' })),
      assignee: opt(str({ description: 'A team member\'s ID such as "p2", or "nobody"' })),
      add_helper: opt(str({ description: 'A team member\'s ID' })),
      approval: opt(oneOf(['none', 'needed', 'approved'])),
      sorted: opt(arr(str(), { description: 'Names of affected people whose problem is now sorted' })),
      add_affected: opt(arr(str())),
    }), (args) => {
      checkReason(args.because);
      const change = changeFrom(args.source);
      const issue = board.get(args.issue);
      if (!issue) throw new Refused(`There is no issue #${args.issue}.`);
      const patch: IssuePatch = {
        title: args.title, type: args.type, urgent: args.urgent, closeReason: args.close_reason, duplicateOf: args.duplicate_of,
        resolution: args.resolution, approval: args.approval, status: args.status === 'open' ? 'new' : args.status,
      };
      if (args.assignee !== undefined) patch.assignee = args.assignee === 'nobody' ? null : args.assignee;
      if (args.add_helper !== undefined && !issue.helpers.includes(args.add_helper)) patch.helpers = [...issue.helpers, args.add_helper];
      if (args.sorted?.length || args.add_affected?.length) {
        const unknown = args.sorted?.filter((name) => !issue.affected.some((a) => a.name.toLowerCase() === name.toLowerCase())) ?? [];
        if (unknown.length) throw new Refused(`Not listed on #${issue.number}: ${unknown.join(', ')}.`);
        patch.affected = [
          ...issue.affected.map((a) => (args.sorted?.some((name) => name.toLowerCase() === a.name.toLowerCase()) ? { ...a, sorted: true } : a)),
          ...(args.add_affected ?? []).map((name) => ({ name, sorted: false })),
        ];
      }
      board.update(args.issue, patch, change, issue.version);
      linkSource(args.source, args.issue, change);
      return issueText(run, args.issue);
    }),
    tool('update_memory', 'Add or close single items in an issue\'s memory. An item with the same key replaces the older one, and "have" closes the matching "need". Files in the source message are attached to the issue.', obj({
      issue: issueNumber, source, add: opt(memoryItems), close: opt(arr(str(), { description: 'Item IDs that no longer matter, such as "i3"' })),
    }), (args) => {
      const change = changeFrom(args.source);
      if (!board.get(args.issue)) throw new Refused(`There is no issue #${args.issue}.`);
      remember(args.issue, { add: args.add ?? [], close: args.close ?? [] }, change);
      linkSource(args.source, args.issue, change);
      return issueText(run, args.issue);
    }),

    tool('send_message', 'Write in a registered chat. Send as little as possible, and nothing that adds nothing.', obj({
      text: str({ description: 'What people will read. Tag with @p2 or @c17.' }),
      because,
      chat: opt(str({ description: 'A chat\'s short name. Leave out for this chat.' })),
      reply_to: opt(str({ description: 'The message to reply to, such as "m870"' })),
      about: opt(arr(int({ minimum: 1 }), { description: 'Issue numbers this is about' })),
      purpose: oneOf(['ask_details', 'remind_details', 'ask_who_handles', 'tag_assignee', 'tag_lead', 'clarify', 'answer', 'inform'], { description: 'Counted for each issue, so you can see how often you have asked' }),
    }), async (args) => {
      checkReason(args.because);
      if (sentCount >= MAX_MESSAGES) throw new Refused('You have already sent enough messages for now. Finish.');
      for (const n of args.about ?? []) if (!board.get(n)) throw new Refused(`There is no issue #${n}.`);
      const target = chatBySlug(args.chat);
      const shown = args.text.replace(/@[pc]\d+/g, '');
      const leaked = shown.match(/(?<![\w#])(?:[mcpfwi]\d+|L\d+)(?![\w])/)?.[0];
      if (leaked) throw new Refused(`"${leaked}" means nothing to people. Use names and issue numbers.`);
      const message = await interfaces.send(project, target.id, { text: args.text, ...(args.reply_to && { replyTo: args.reply_to }) });
      sentCount++;
      for (const n of args.about ?? []) {
        links.add(message.id, n);
        board.record(n, { action: 'said', after: { purpose: args.purpose, message: message.id, chat: target.slug, text: message.text, because: args.because } }, { actor: { kind: 'bot' }, source: message.id });
      }
      return `Sent as ${message.id}.`;
    }),
    tool('react', 'React to a message instead of writing, when that is enough.', obj({ message: str(), emoji: str({ maxLength: 8 }), because }), async (args) => {
      checkReason(args.because);
      await interfaces.react(project, args.message, args.emoji);
      return 'Done.';
    }),

    tool('wake_me', 'Wake yourself up later to look again. Use it for any waiting. If it turns out to be settled by then, nothing happens.', obj({
      after: str({ description: 'The name of a timing, such as "pickup_wait", a length such as "2 hours", or a date and time such as "2026-12-23T09:00"' }),
      reason: str({ description: 'What to check and what to do then' }),
      because,
      issue: opt(issueNumber),
      skip_if: opt(oneOf([...SETTLED], { description: 'When the wake-up is no longer needed: the issue is assigned, the details were given, or it is finished' })),
      repeat: opt(bool({ description: 'Repeat at the same interval. Only for lengths of time.' })),
      urgent: opt(bool({ description: 'True to wake even in quiet hours' })),
    }), (args) => {
      checkReason(args.because);
      if (args.issue !== undefined && !board.get(args.issue)) throw new Refused(`There is no issue #${args.issue}.`);
      const skipIf = args.skip_if ?? 'never';
      if (skipIf !== 'never' && args.issue === undefined) throw new Refused('skip_if needs an issue number.');
      const same = args.issue !== undefined && skipIf !== 'never' && wakeups.pending(project, chat.id).find((w) => w.issue === args.issue && w.skipIf === skipIf);
      if (same) return `You already have ${same.id} for this, due ${shortTime(same.due, look.timeZone)}: ${same.reason}`;
      const length = duration(knowledge.timing(args.after, chat.slug) ?? args.after);
      const timeZone = validTimeZone(knowledge.timing('time_zone', chat.slug));
      const at = length !== undefined ? new Date(clock.now().getTime() + length) : localTime(args.after, timeZone);
      if (!at) throw new Refused(`"${args.after}" isn't a timing, a length of time or a date and time.`);
      if (at.getTime() < clock.now().getTime() - 60_000) throw new Refused('That time has already passed.');
      const due = args.urgent ? at : afterQuietHours(at, knowledge.timing('quiet_hours', chat.slug), timeZone);
      const wake = wakeups.set({ project, interfaceId: chat.id, issue: args.issue ?? null, due, reason: args.reason, skipIf, every: args.repeat ? (length ?? null) : null });
      return `Set ${wake.id} for ${shortTime(wake.due, timeZone)}.`;
    }),
    tool('cancel_wake_up', 'Cancel a wake-up that is no longer needed.', obj({ id: str() }), ({ id }) => { wakeups.cancel(project, id); return 'Cancelled.'; }),

    tool('save_lesson', 'Remember how to handle a kind of situation from now on. Use it when a team member corrects you, tells you how to work, or shows by what they ask for what this kind of issue needs. A yes for one case is not a lesson.', obj({
      source, when: str({ description: 'The situation, general enough to recognise next time' }), do: str({ description: 'What to do then' }),
      only_here: opt(bool({ description: 'True if it applies only in this chat' })),
      replaces: opt(str({ description: 'The lesson this corrects, such as "L7"' })),
    }), (args) => {
      const lesson = knowledge.learn({ when: args.when, do: args.do, chat: args.only_here ? chat.slug : null, ...(args.replaces && { replaces: args.replaces }) }, changeFrom(args.source));
      return `Saved as ${lesson.id}.`;
    }),
    tool('forget_lesson', 'Drop a lesson when a team member says it no longer applies.', obj({ id: str(), source }), (args) => { knowledge.forget(args.id, changeFrom(args.source)); return 'Forgotten.'; }),
  ];
}

/** Reads '2026-12-23T09:00' as a time in the project's own time zone. */
function localTime(value: string, timeZone: string): Date | undefined {
  const match = value.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2})?(Z|[+-]\d{2}:\d{2})?$/);
  if (!match) return undefined;
  const asUtc = new Date(`${match[1]}T${match[2]}:00${match[3] ?? 'Z'}`);
  if (match[3] || Number.isNaN(asUtc.getTime())) return Number.isNaN(asUtc.getTime()) ? undefined : asUtc;
  const shown = new Date(`${new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' }).format(asUtc).replace(' ', 'T')}Z`);
  return new Date(asUtc.getTime() - (shown.getTime() - asUtc.getTime()));
}
