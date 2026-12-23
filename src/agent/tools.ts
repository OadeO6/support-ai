import type { AgentTool, AgentToolResult } from '@earendil-works/pi-agent-core';
import { arr, bool, int, obj, oneOf, opt, str, type Static } from '@earendil-works/pi-schema';
import { findIssues } from '../board/find.ts';
import { findWaits, waitKey, waitName, type Board, type Issue, type IssuePatch, type NewDetail, type NewWait, type Wait } from '../board/index.ts';
import type { Interface, Interfaces } from '../interfaces/index.ts';
import { advice, draftText, KINDS, notAdded, sinceSeen, unknownNames, type Knowledge, type NewItem, type Place, type Words } from '../knowledge/index.ts';
import type { Person, ProjectPeople } from '../projects/index.ts';
import type { Media } from '../media/index.ts';
import type { Skill } from '../skills/index.ts';
import { Refused, type Change } from '../shared/change.ts';
import { alike, sameName, slugOf } from '../shared/names.ts';
import { afterQuietHours, duration, localTime, shortTime, validTimeZone, type Clock } from '../shared/time.ts';
import { SETTLED, type WakeUps } from '../wakeups/index.ts';
import type { Made, Run } from './store.ts';
import { issueLine, issueView, itemLine, messageLine, pdfText, plain, playbookText, restingLine, runText, type Looks } from './view.ts';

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
  /** Looking back over finished work: only memory can change, and a finished issue may be the source. */
  lookingBack: boolean;
  /** The admin's words as this run was shown them, so what it points to can be checked. */
  words: Words;
  /** The skills it may use in this chat. */
  skills: Skill[];
  /** The version of each issue as this run last saw it, so it can't overwrite what another chat wrote meanwhile. */
  shown: Map<number, number>;
  /** What the bot did in this project before, in any chat. Newest first. */
  records: (limit: number) => Run[];
  /** What to tell the team it learned, and what to tell the admin about their instructions. The engine sends these. */
  learned: { item: string; tell: string }[];
  /** Risky things that need a yes. The engine asks for it, so it can't be forgotten. */
  toConfirm: { item: string; tell: string; by: string | null; source: string }[];
  toAdmin: string[];
};

const MAX_MESSAGES = 5;
/** Which kind of wait a message asks about, so the board can count how often someone was asked. */
const ASKS: Record<string, 'detail' | 'approval'> = { ask_details: 'detail', remind_details: 'detail', ask_approval: 'approval' };
const text = (value: string, made?: Made): AgentToolResult => ({ content: [{ type: 'text', text: value }], details: made });

const because = str({ description: 'What you are acting on: a paragraph "§3", a rule "R4", a playbook step or memory item "k7", or several with commas. Use "request" when a team member asked for exactly this, or "judgement" when nothing covers it.' });
const source = str({ description: 'What this rests on: the message ID, such as "m870". For a reaction, the message and the person: "m870/p2". When only a wake-up led to it, its ID, such as "w5".' });
/** Wording that would let people skip a permission, move money or give away private details. */
const LOOSENS = /\b(no|not|never|without|don'?t|doesn'?t|skip|stop|remove|drop)\b[^.]{0,40}\b(approv\w*|permission|leader'?s?|go-?ahead)|\b(refund|waive|discount|free of charge|for free)\w*|\b(share|give out|reveal)\b[^.]{0,40}\b(phone|number|amount|receipt|payment|private|personal)/i;
/** Nobody should be asked for these in a chat. */
const SECRETS = /\b(password|pin|otp|cvv|card number|bvn|secret)\b/i;
/** Kinds that can decide who is allowed what. Asking people for their own details, or noting a cause, can't. */
const DECIDES: NewItem['kind'][] = ['rule', 'approval', 'fact', 'notice'];
/** Saying what a playbook covers, what usually causes something or who handles it lets nobody skip anything. */
const HARMLESS: NewItem['kind'][] = ['when', 'cause', 'handler', 'ask'];
const isRisky = (item: NewItem, said: boolean) => (LOOSENS.test(item.text) && !HARMLESS.includes(item.kind)) || (item.kind === 'ask' && SECRETS.test(item.text)) || (said && DECIDES.includes(item.kind));
/** Learning one of these changes what the bot does, so the team hears about it. */
const TOLD: NewItem['kind'][] = ['rule', 'notice', 'ask', 'approval', 'avoid', 'handler'];

/** Who may agree to risky learning: the admin, and anyone named in the settings. */
export function mayConfirm(personId: string | undefined, people: ProjectPeople, knowledge: Knowledge): boolean {
  const person = personId === undefined ? undefined : people.get(personId);
  if (!person?.team) return false;
  const named = (knowledge.setting('may_agree') ?? '').split(/,|\band\b/).map((name) => name.trim().toLowerCase());
  return person.admin === true || named.includes(person.name.toLowerCase()) || named.includes(person.id);
}
export const confirmers = (people: ProjectPeople, knowledge: Knowledge) => people.list().filter((p) => mayConfirm(p.id, people, knowledge));
const isWith = (chat: Interface, person: Person) => chat.kind === 'direct' && person.accounts?.some((a) => a.address === chat.chat) === true;
/** An interface as people name it: by its name or its short name. */
export const namedChat = <C extends Pick<Interface, 'name' | 'slug'>>(chats: C[], name: string | undefined): C | undefined => { const wanted = name?.trim().toLowerCase(); return chats.find((c) => c.slug === wanted || c.name.toLowerCase() === wanted); };
/** Where the team hears what was learned, if the admin chose a place. */
export const teamPlace = (chats: Interface[], knowledge: Knowledge) => namedChat(chats, knowledge.setting('tell_team'));
/** Of the lines only the admin uses, the one they wrote on last. Before they have written on either, the web. */
export const ownLine = (chats: Interface[], interfaces: Pick<Interfaces, 'history'>) => {
  const lastWord = (chat: Interface) => interfaces.history(chat.project, chat.id, { limit: 30 }).findLast((m) => m.from)?.at ?? '';
  return chats.filter((c) => c.builtIn).reverse().sort((a, b) => lastWord(b).localeCompare(lastWord(a)))[0];
};
/** A person's own registered chat, if they have one. The admin's own lines don't count, because they are seen only when they are opened. */
export const chatWith = (person: Person, chats: Interface[]) => chats.find((c) => !c.builtIn && isWith(c, person));
/** Who a private chat is with. */
export const personIn = (chat: Interface, people: Pick<ProjectPeople, 'list'>) => people.list().find((p) => isWith(chat, p));
const issueNumber = int({ minimum: 1, description: 'The issue number' });
const memoryItems = arr(obj({
  kind: oneOf([...KINDS.issue], { description: 'conflict: things that disagree. ruling: a decision and who made it. tried: attempted and the result. person: how to treat them. ref: another issue or lesson. next: what should happen next. cause and fix: once solved.' }),
  key: opt(str({ description: 'Required for ref: what it points to, such as "#31" or "k7". Otherwise a short name, so a newer item replaces this one.' })),
  text: str({ description: 'Short and complete. For ref, why it matters.' }),
  claim: opt(bool({ description: 'True if only someone\'s word' })),
  team: opt(bool({ description: 'True if submitters must not hear it' })),
}));
const approver = opt(str({ description: 'With an approval that is needed: who must give it, as an ID or in words' }));
/** What the board shows people. The same in a new issue and in a changed one. */
const boardParts = {
  labels: opt(arr(str(), { description: 'What kind of issue it is, in one or two labels such as "Camp ID". Replaces the present ones.' })),
  details: opt(arr(obj({
    label: str({ description: 'Short and general, such as "Payment reference"' }), value: str({ description: 'Only the fact. Who said it, or where it was seen, is shown beside it.' }),
    from: opt(str({ description: 'The file or message it is in, if that isn\'t the source, such as "f12"' })),
    team: opt(bool({ description: 'True if people outside the team must not hear it' })),
  }), { description: 'Facts that are known. One with the same label replaces the old value.' })),
  needed: opt(arr(obj({ label: str({ description: 'The detail that is missing, under the label it will have' }), who: opt(str({ description: 'Who must give it, as an ID. Leave out for whoever reported the issue.' })) }))),
  waits_for: opt(arr(obj({ what: str({ description: 'Anything else it can\'t go on without, in a few words' }), who: str({ description: 'Who it depends on: an ID, or words such as "the bank"' }) }))),
  files: opt(arr(obj({ file: str({ description: 'Such as "f12"' }), says: str({ description: 'What is in it, in one line for the team, such as "Receipt, 11 June, in the name Kola Obi"' }) }))),
};

export function issueText(run: Pick<RunContext, 'board' | 'knowledge' | 'people' | 'look' | 'interfaces' | 'project'> & Partial<Pick<RunContext, 'shown'>>, number: number): string {
  const issue = run.board.get(number);
  if (!issue) throw new Refused(`There is no issue #${number}.`);
  run.shown?.set(number, issue.version);
  return issueView({
    issue, memory: run.knowledge.items(`issue:${number}`), log: run.board.log(number), notes: run.board.notes(number), files: run.board.files(number),
    referredBy: run.knowledge.referring(`#${number}`), people: run.people, look: run.look, from: (source) => run.interfaces.saidBy(run.project, source),
  });
}

export function buildTools(run: RunContext): AgentTool<any>[] {
  const { project, chat, interfaces, board, knowledge, people, wakeups, clock, links, look } = run;
  let sentCount = 0;
  /** The admin may see everything in their project. Elsewhere, what one chat knows stays in that chat. */
  const withAdmin = !run.lookingBack && personIn(chat, people)?.admin === true;
  /** Instructions are worked out only where nobody but the admin can be. */
  const drafting = withAdmin;
  const nameOf = (slug: string) => interfaces.list(project).find((c) => c.slug === slug)?.name;
  const mayRead = (place: Place) => withAdmin || !place.startsWith('chat:') || place === `chat:${chat.id}`;
  /** What was said stays where it was said, too. The code holds it back, because someone could talk the AI into telling. */
  const mayHear = (interfaceId: string) => withAdmin || interfaceId === chat.id;
  const messageHere = (id: string) => { const message = interfaces.message(project, id); return message && mayHear(message.interfaceId) ? message : undefined; };
  /** A file is seen where it was sent. Once it is on an issue it belongs to the issue, which is the same in every chat. */
  const fileHere = (id: string) => { const from = interfaces.sentWith(project, id); return (from && mayHear(from.interfaceId)) || board.hasFile(id) ? interfaces.file(project, id) : undefined; };
  const chatName = (id: string) => (id === chat.id ? 'this chat' : interfaces.get(project, id)?.slug ?? 'a removed chat');
  const placeName = (place: Place) => (place.startsWith('chat:') ? chatName(place.slice(5)) : place);

  /** Turns the source the AI names into a change record. Whose word it is comes from the stored message, never from the AI. */
  const changeFrom = (id: string): Change => {
    if (run.events.has(id)) return { actor: { kind: 'bot' }, source: id };
    if (/^#\d+$/.test(id)) {
      if (!run.lookingBack) throw new Refused('Point to the message this rests on, not to an issue.');
      if (!board.get(Number(id.slice(1)))) throw new Refused(`There is no issue ${id}.`);
      return { actor: { kind: 'bot' }, source: id };
    }
    const [messageId, reactor] = id.split('/') as [string, string | undefined];
    // Looking back over finished work, it is shown what was said about it in every chat, and tells nobody.
    const message = run.lookingBack ? interfaces.message(project, messageId) : messageHere(messageId);
    if (!message) throw new Refused(`"${id}" isn't a message or wake-up you can point to. Use an ID shown in the chat.`);
    let from = message.from;
    if (reactor !== undefined) {
      const reaction = message.reactions.find((r) => r.by && (r.by.id === reactor || r.by.person?.id === reactor));
      if (!reaction) throw new Refused(`${reactor} has no reaction on ${messageId}.`);
      from = reaction.by;
    }
    return { actor: { kind: 'bot' }, source: id, ...(from?.person && { onWordOf: from.person.id }) };
  };
  /** Accepts several, such as "S1, P2". `asking` allows something that waits for a yes, since asking about it is the point. */
  const checkReason = (reasons: string, asking = false) => {
    const all = reasons.split(/[,;\s]+/).filter(Boolean);
    if (all.length === 0) throw new Refused('Say in "because" what you are acting on: the mark of the words, "request" or "judgement".');
    for (const reason of all) checkOne(reason, asking);
  };
  const used = (reasons: string, issue: number) => { for (const reason of reasons.split(/[,;\s]+/)) knowledge.use(reason, issue); };
  const checkOne = (reason: string, asking: boolean) => {
    if (reason === 'request' || reason === 'judgement' || [...run.words.paragraphs, ...run.words.rules].some((w) => w.id === reason)
      || knowledge.playbooks().some((p) => p.name === reason) || run.skills.some((s) => s.name === reason)) return;
    const item = knowledge.item(reason);
    if (item?.state === 'active' && mayRead(item.place)) return;
    if (item?.state === 'proposed' && asking) return;
    if (item?.state === 'proposed') throw new Refused(`${reason} is waiting for a yes, so it is not in effect yet.`);
    throw new Refused(`"${reason}" isn't a paragraph, rule, playbook or memory item here. Give the mark of the words you are following, such as "§3" or "R4", a memory item's ID, a playbook's name, "request" or "judgement".`);
  };
  const linkSource = (id: string, issue: number, change: Change) => {
    const messageId = id.split('/')[0]!;
    const message = interfaces.message(project, messageId);
    if (!message) return;
    links.add(messageId, issue);
    if (id === messageId) for (const file of message.files) board.addFile(issue, file, change);
  };
  const remember = (issue: number, items: Parameters<Knowledge['remember']>[1], change: Change) => {
    const { added, closed } = knowledge.remember(`issue:${issue}`, items, change);
    if (added.length || closed.length) {
      board.record(issue, { action: 'memory', before: closed.map((i) => `${i.kind} ${i.key ?? ''} ${i.text}`), after: added.map((i) => `${i.kind} ${i.key ?? ''} ${i.text}`) }, change);
    }
  };
  type Parts = { labels?: string[]; details?: { label: string; value: string; from?: string; team?: boolean }[]; needed?: { label: string; who?: string }[]; waits_for?: { what: string; who: string }[] };
  /** People are named by their IDs. Anything else is kept as words. */
  const whoIs = (who: string | undefined) => {
    if (who === undefined || !/^[cp]\d+$/.test(who)) return who;
    if (!people.get(who) && !interfaces.contact(project, who)) throw new Refused(`There is no person ${who}.`);
    return who;
  };
  const toBoard = (args: Parts, source: string): { details: NewDetail[]; waiting: NewWait[] } => ({
    details: (args.details ?? []).map(({ label, value, from, team }) => {
      // A reaction keeps who reacted, so a yes from someone outside the team never passes for the word of whoever wrote the message.
      const place = from ?? source;
      const known = place.startsWith('f') ? fileHere(place) !== undefined : place.startsWith('m') && messageHere(place.split('/')[0]!) !== undefined && interfaces.saidBy(project, place) !== undefined;
      if (!known && from !== undefined) throw new Refused(`"${place}" isn't a message or file "${label}" can come from.`);
      return { label, value, from: known ? place : null, ...(team !== undefined && { team }) };
    }),
    waiting: [
      ...(args.needed ?? []).map(({ label, who }): NewWait => ({ kind: 'detail', what: label, ...(who !== undefined && { who: whoIs(who)! }) })),
      ...(args.waits_for ?? []).map(({ what, who }): NewWait => ({ kind: 'other', what, who: whoIs(who)! })),
    ],
  });
  /** New words that look like ones in use, for the AI to think about. Only it can tell whether they mean the same. */
  const newWords = (args: Parts, before: { labels: string[]; details: string[] }) => {
    const hint = (kind: string, given: string[], known: string[]) => given.filter((g) => !known.some((k) => sameName(g, k))).flatMap((g) => { const near = alike(g, known); return near.length ? [`"${g}" is a new ${kind}. If it means the same as ${near.map((n) => `"${n}"`).join(' or ')}, use that instead.`] : []; });
    return [...hint('label', args.labels ?? [], before.labels), ...hint('detail label', [...(args.details ?? []), ...(args.needed ?? [])].map((d) => d.label), before.details)].join('\n');
  };
  const approvalFrom = (who: string | undefined): NewWait[] => [{ kind: 'approval', what: 'Approval', ...(who !== undefined && { who: whoIs(who)! }) }];
  const inUse = () => ({ labels: board.labels().map((l) => l.label), details: board.detailLabels().map((l) => l.label) });
  /** The issue is saved by now, so whatever can't be added to it is reported beside it, never as a refusal of the whole. */
  const alsoTry = (parts: (() => void)[]): string => {
    const problems = parts.flatMap((part) => { try { part(); return []; } catch (error) { if (error instanceof Refused) return [error.message]; throw error; } });
    return problems.length ? `The issue is saved. Only this part was not: ${problems.join(' ')}` : '';
  };
  const describing = (issue: number, files: { file: string; says: string }[] | undefined, change: Change) => (files ?? []).map(({ file, says }) => () => {
    const known = fileHere(file);
    if (!known) throw new Refused(`There is no file "${file}" here.`);
    board.addFile(issue, known, change);
    board.describeFile(issue, file, says, change);
  });
  /** What a message asks for, so nobody is counted as asked who wasn't. */
  const askedFor = (issue: Issue, args: { purpose: string; text: string; reply_to?: string; asks_for?: string[] }, target: Interface): Wait[] => {
    if (args.asks_for?.length) return args.asks_for.flatMap((words) => findWaits(issue.waiting, words));
    const kind = ASKS[args.purpose];
    const open = issue.waiting.filter((w) => w.kind === kind);
    if (open.length < 2) return open;
    const writer = args.reply_to ? interfaces.message(project, args.reply_to)?.from : undefined;
    const spokenTo = new Set([...args.text.matchAll(/@([pc]\d+)/g)].map((m) => m[1]!).concat(writer ? [writer.id] : [], personIn(target, people)?.id ?? []));
    const ids = (id: string | null) => { const contact = id?.startsWith('c') ? interfaces.contact(project, id) : undefined; return [id, contact?.person?.id].filter((x) => x !== null && x !== undefined); };
    const theirs = open.filter((w) => ids(w.who ?? issue.submitter.id).some((id) => spokenTo.has(id)));
    if (theirs.length === 0) throw new Refused(`#${issue.number} waits for several things: ${open.map((w) => `"${waitName(w)}"`).join(', ')}. Say in "asks_for" which of them this message asks for.`);
    return theirs;
  };
  const chatBySlug = (slug: string | undefined): Interface => {
    if (slug === undefined || slug === chat.slug) return chat;
    const found = interfaces.list(project).find((c) => c.slug === slug);
    if (!found) throw new Refused(`There is no registered chat "${slug}". Registered: ${interfaces.list(project).map((c) => c.slug).join(', ')}.`);
    return found;
  };

  /** Playbooks shown so far in this run, so one isn't repeated each time. */
  const withPlaybook = (labels: string[], number: number, hints: string) => {
    const books = knowledge.playbooks().filter((p) => labels.some((label) => sameName(p.name, label)));
    return [issueText(run, number), ...books.map((p) => playbookText(p.name, knowledge, look.timeZone)), hints].filter(Boolean).join('\n\n');
  };
  const placeOf = (where: string): Place => {
    if (where === 'project') return 'project';
    if (where === 'chat') return `chat:${chat.id}`;
    const [level, name = ''] = where.split(':') as [string, string | undefined];
    if (level === 'playbook') {
      const slug = slugOf(name);
      if (slug.length < 2 || slug.length > 40 || /[/\\]/.test(slug)) throw new Refused('Name the playbook after the kind of issue, with the words of its label, such as "playbook:missing_camp_id".');
      // One kind of issue has one playbook, however its name is written.
      return `playbook:${knowledge.playbooks().find((p) => sameName(p.name, slug))?.name ?? slug}`;
    }
    if (level === 'person') {
      if (!people.get(name)) throw new Refused(/^c\d+$/.test(name) ? `${name} isn't registered in the project. Save it with where "chat", kind "person" and their ID as the key.` : `There is no person "${name}".`);
      return `person:${name}`;
    }
    throw new Refused('Use "project", "chat", "playbook:<kind of issue>" or "person:<ID>".');
  };
  /** The admin's words behind what the bot last did about the issues a correction is about. Learning can't change those. */
  const behind = (source: string): string[] => {
    const message = interfaces.message(project, source.split('/')[0]!);
    const issues = new Set([source, message?.replyTo].flatMap((id) => (id ? links.of(id.split('/')[0]!) : [])));
    for (const [, n] of message?.text.matchAll(/#(\d{1,6})\b/g) ?? []) issues.add(Number(n));
    if (issues.size === 0) return [];
    /** Opening an issue has no number to give. What it answered starts with it. */
    const about = (s: Run['steps'][number]) => { const { issue, about } = s.args as { issue?: number; about?: number[] }; const opened = s.tool === 'create_issue' ? Number(s.result.match(/^#(\d+)/)?.[1]) : undefined; return [issue, opened, ...(about ?? [])].some((n) => n !== undefined && issues.has(n)); };
    const step = run.records(60).flatMap((r) => [...r.steps].reverse()).find((s) => !s.refused && ['create_issue', 'send_message', 'update_issue', 'react', 'wake_me'].includes(s.tool) && about(s));
    // The marks may have moved since, and the words may have been changed already.
    const now = knowledge.words();
    return (step?.words ?? []).flatMap((w) => { const still = [...now.paragraphs, ...now.rules].find((x) => x.path === w.path && x.text === w.text); return still ? [`${still.id} ${restingLine(still, nameOf)}`] : []; });
  };
  const later = (value: string): Date => {
    const length = duration(value);
    const at = length !== undefined ? new Date(clock.now().getTime() + length) : localTime(value, look.timeZone);
    if (!at) throw new Refused(`"${value}" isn't a length of time or a date and time such as "2026-12-23T17:00".`);
    return at;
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
    tool('search', 'Search past and current issues, what you have learned, and old messages' + (withAdmin ? ' in every chat' : ' in this chat') + '. Use it before opening an issue, to find duplicates and similar cases.',
      obj({ text: str({ description: 'Words to look for' }) }), ({ text: words }) => {
        const issues = findIssues(board, knowledge, words, 6).map((i) => issueText(run, i.number));
        const messages = interfaces.search(project, words, { limit: 8, interfaceId: withAdmin ? undefined : chat.id }).map((m) => messageLine(m, look));
        const items = knowledge.searchItems(words, 12).filter((i) => mayRead(i.place));
        return [`Issues:\n${issues.join('\n') || 'none'}`, `Learned:\n${items.map((i) => `${placeName(i.place)} ${itemLine(i, look.timeZone)}`).join('\n') || 'none'}`, `Messages:\n${messages.join('\n') || 'none'}`].join('\n\n');
      }),
    tool('open', 'Open one thing in full: an issue "#42", a message "m870" with those around it, a file "f12", something you learned "k7" with what it replaced, a playbook by its name, or an instruction document by its path. "board" shows every open issue and those finished lately, and "memory" everything you have learned.' + (withAdmin ? ' The short name of a chat, such as "team-group", shows what was said there lately.' : ''),
      obj({ id: str(), page: opt(int({ minimum: 1, description: 'For a PDF: show this page as an image' })) }), async ({ id, page }) => {
        if (/^#?\d+$/.test(id)) {
          const number = Number(id.replace('#', ''));
          return `${issueText(run, number)}\n\nLog:\n${board.log(number).filter((e) => e.action !== 'memory').slice(-30).map((e) => `${shortTime(e.at, look.timeZone)} ${e.action}${e.field ? ` ${e.field}` : ''}: ${plain(JSON.stringify(e.before))} → ${plain(JSON.stringify(e.after), 300)} [${e.change.source ?? ''}${e.change.onWordOf ? `, on the word of ${e.change.onWordOf}` : ''}]`).join('\n')}`;
        }
        if (id === 'board') {
          const all = board.list();
          const finished = all.filter((i) => i.status === 'resolved' || i.status === 'closed').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          const line = (i: (typeof all)[number]) => `${issueLine(i, people)} | opened ${shortTime(i.createdAt, look.timeZone)}, last change ${shortTime(i.updatedAt, look.timeZone)}`;
          const still = all.filter((i) => !finished.includes(i));
          return `Open, ${still.length}:\n${still.slice(0, 60).map(line).join('\n') || 'none'}\n\nFinished, ${finished.length}. The latest:\n${finished.slice(0, 30).map(line).join('\n') || 'none'}`;
        }
        if (id === 'memory') {
          const part = (title: string, place: Place) => { const items = knowledge.items(place); return items.length ? [`${title}:`, ...items.map((i) => `  ${itemLine(i, look.timeZone)}`)] : []; };
          return [
            ...part('project', 'project'), ...knowledge.playbooks().map((p) => playbookText(p.name, knowledge, look.timeZone)),
            ...interfaces.list(project).filter((c) => mayRead(`chat:${c.id}`)).flatMap((c) => part(`in ${chatName(c.id)}`, `chat:${c.id}`)),
            ...people.list().flatMap((p) => part(`about ${p.name}`, `person:${p.id}`)),
            ...(knowledge.waiting().length ? ['waiting for a yes, so not in effect:', ...knowledge.waiting().map((i) => `  ${placeName(i.place)} ${itemLine(i, look.timeZone)}`)] : []),
          ].join('\n') || 'You have learned nothing yet.';
        }
        if (/^m\d+$/.test(id)) {
          const message = messageHere(id);
          if (!message) throw new Refused(`There is no message ${id} in this chat.`);
          const around = [...interfaces.history(project, message.interfaceId, { before: id, limit: 4 }), message, ...interfaces.history(project, message.interfaceId, { after: id, limit: 4 })];
          return `In ${interfaces.get(project, message.interfaceId)?.slug ?? 'a removed chat'}:\n${around.map((m) => messageLine(m, look)).join('\n')}`;
        }
        if (/^f\d+$/.test(id)) {
          const found = fileHere(id) && await interfaces.readFile(project, id);
          if (!found) throw new Refused(`There is no file ${id} here.`);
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
        if (/^k\d+$/.test(id)) {
          const item = knowledge.item(id);
          if (!item || !mayRead(item.place)) throw new Refused(`There is nothing learned called ${id} here.`);
          const older = knowledge.history(id);
          return [`${placeName(item.place)} ${itemLine(item, look.timeZone)}, ${item.state}`, ...(older.length ? [`It replaced:\n${older.map((o) => itemLine(o, look.timeZone)).join('\n')}`] : [])].join('\n');
        }
        const elsewhere = withAdmin && interfaces.list(project).find((c) => c.slug === id);
        if (elsewhere) return `Said lately in ${id}:\n${interfaces.history(project, elsewhere.id, { limit: 40 }).map((m) => messageLine(m, look)).join('\n') || 'nothing yet'}`;
        if (id === 'draft' && drafting) {
          const draft = knowledge.draft();
          return Object.entries(draft?.docs ?? {}).map(([path, content]) => `=== ${path} ===\n${content || '(to be removed)'}`).join('\n\n') || 'Nothing has been written in the draft yet.';
        }
        if (knowledge.playbooks().some((p) => p.name === id)) return playbookText(id, knowledge, look.timeZone);
        const content = knowledge.read(id);
        if (!content) return `There is nothing called "${id}" yet.`;
        return content;
      }),

    tool('my_records', 'See exactly what you did before, in any chat, and why: what was new, each step, what was refused, and your private note. Use it whenever you are asked why you did or didn\'t do something, or what you have been doing.', obj({
      about: opt(str({ description: 'Only records about this issue or message, such as "#42" or "m870"' })),
      chat: opt(str({ description: 'Only records from this chat, by its short name' })),
    }), ({ about, chat: slug }) => {
      const only = slug === undefined ? undefined : chatBySlug(slug).id;
      // The list of other open issues is shown every time, so being on it doesn't make a record about that issue.
      const text = (r: Run) => `${r.saw.replace(/<other_open_issues>[\s\S]*?<\/other_open_issues>/, '')} ${JSON.stringify(r.steps)} ${r.note}`;
      const word = about?.replace(/^(\d+)$/, '#$1');
      const wanted = word && new RegExp(`${word.replace(/[^\w#]/g, '')}\\b${word.startsWith('#') ? `|"(issue|duplicate_of)":${word.slice(1)}\\b` : ''}`);
      const found = run.records(400).filter((r) => (only ? r.interfaceId === only : wanted || r.interfaceId !== chat.id) && (!wanted || wanted.test(text(r)))).slice(0, 8);
      return found.reverse().map((r) => runText(r, r.interfaceId === 'look-back' ? 'looking back over finished work' : `in ${chatName(r.interfaceId)}`, look.timeZone, nameOf)).join('\n\n') || 'There are no records of that. You may not have been running, or it was never shown to you.';
    }),

    tool('create_issue', 'Put a new issue on the board. Files in the message are attached automatically. Search first, unless you already know it is new.', obj({
      source, because,
      title: str({ description: 'A few plain words that say what is wrong, such as "Paid, but no camp ID"' }),
      description: str({ description: 'What the problem is, in a few plain sentences that make sense to someone who never saw the chat' }),
      ...boardParts,
      submitter: opt(str({ description: 'The ID of the person with the problem, if it is not whoever wrote the message' })),
      urgent: opt(bool()),
      needs_approval: opt(bool({ description: 'True if a past case, your instructions or a rule says someone must allow it' })),
      approver,
      separate: opt(bool({ description: 'True if this message holds another problem of the same kind, besides the one you already opened from it' })),
      memory: opt(memoryItems),
    }), (args) => {
      checkReason(args.because);
      const change = changeFrom(args.source);
      const message = interfaces.message(project, args.source.split('/')[0]!);
      const contact = args.submitter ? (interfaces.contact(project, args.submitter) ?? interfaces.contacts(project).find((c) => c.person?.id === args.submitter)) : message?.from;
      if (!contact) throw new Refused("Say whose issue this is: give the message they wrote as the source, or their ID as the submitter.");
      const before = inUse();
      const parts = toBoard(args, args.source);
      const fresh = {
        title: args.title, description: args.description, ...(args.labels && { labels: args.labels }), submitter: { id: contact.id, name: contact.name }, ...parts,
        waiting: [...parts.waiting, ...(args.needs_approval ? approvalFrom(args.approver) : [])],
        urgent: args.urgent ?? false, interfaceId: message?.interfaceId ?? chat.id, ...(args.separate && { separate: true }),
      };
      const known = args.separate ? undefined : board.already(fresh, change);
      if (known) return `Nothing new was opened. You already opened this from the same message:\n${issueText(run, known.number)}\nTo change it, use update_issue. If the message holds a second problem of this kind, say so with "separate".`;
      const issue = board.create(fresh, change);
      linkSource(args.source, issue.number, change);
      const problems = alsoTry([...describing(issue.number, args.files, change), ...(args.memory?.length ? [() => remember(issue.number, { add: args.memory! }, change)] : [])]);
      used(args.because, issue.number);
      return text(withPlaybook(issue.labels, issue.number, [problems, newWords(args, before)].filter(Boolean).join('\n')), { issue: issue.number });
    }),
    tool('update_issue', 'Change an issue on the board. Give only what changes. Assigning, resolving, closing, confirming a detail, and clearing or approving an approval need a team member\'s message or reaction as the source.', obj({
      issue: issueNumber, source, because,
      title: opt(str()), description: opt(str({ description: 'The whole description as it should read now. What a person wrote in it must stay word for word.' })),
      ...boardParts,
      remove_details: opt(arr(str(), { description: 'Labels of details that are wrong or don\'t belong' })),
      confirm_details: opt(arr(str(), { description: 'Labels of details that a team member just said are right' })),
      no_longer_waits_for: opt(arr(str(), { description: 'What no longer has to be awaited, in the words shown' })),
      urgent: opt(bool()),
      status: opt(oneOf(['open', 'resolved', 'closed'])),
      close_reason: opt(oneOf(['duplicate', 'withdrawn', 'not_an_issue', 'no_reply'])),
      duplicate_of: opt(int({ minimum: 1 })),
      resolution: opt(str({ description: 'What fixed it, when resolving' })),
      assignee: opt(str({ description: 'A team member\'s ID such as "p2", or "nobody"' })),
      add_helper: opt(str({ description: 'A team member\'s ID' })),
      approval: opt(oneOf(['none', 'needed', 'approved'])), approver,
    }), (args) => {
      checkReason(args.because);
      const change = changeFrom(args.source);
      const issue = board.get(args.issue);
      if (!issue) throw new Refused(`There is no issue #${args.issue}.`);
      // Texts and labels are given back whole, so what someone wrote meanwhile would be lost without a word.
      const seen = run.shown.get(args.issue);
      if ((args.description !== undefined || args.labels !== undefined) && seen !== undefined && seen !== issue.version) throw new Refused(`#${args.issue} was changed by someone else after you read it, so nothing was saved. It is now:\n${issueText(run, args.issue)}`);
      const parts = toBoard(args, args.source);
      const patch: IssuePatch = {
        title: args.title, description: args.description, labels: args.labels, urgent: args.urgent, closeReason: args.close_reason, duplicateOf: args.duplicate_of,
        resolution: args.resolution, ...(args.approval !== 'needed' && { approval: args.approval }), status: args.status === 'open' ? 'new' : args.status,
        details: { set: parts.details, remove: args.remove_details ?? [], confirm: args.confirm_details ?? [] },
        waiting: { add: [...parts.waiting, ...(args.approval === 'needed' ? approvalFrom(args.approver) : [])], end: args.no_longer_waits_for ?? [] },
      };
      if (args.assignee !== undefined) patch.assignee = args.assignee === 'nobody' ? null : args.assignee;
      if (args.add_helper !== undefined && !issue.helpers.includes(args.add_helper)) patch.helpers = [...issue.helpers, args.add_helper];
      const before = inUse();
      const now = board.update(args.issue, patch, change);
      linkSource(args.source, args.issue, change);
      const problems = alsoTry(describing(args.issue, args.files, change));
      used(args.because, args.issue);
      return withPlaybook(now.labels.filter((label) => !issue.labels.includes(label)), args.issue, [problems, newWords(args, before)].filter(Boolean).join('\n'));
    }),
    tool('update_memory', 'Add or close single items in the memory of an issue, which only you see. An item with the same kind and key replaces the older one. Facts and what is missing go on the board, with update_issue.', obj({
      issue: issueNumber, source, because: opt(str()), add: opt(memoryItems), close: opt(arr(str(), { description: 'Item IDs that no longer matter, such as "i3"' })),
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
      purpose: oneOf(['ask_details', 'remind_details', 'ask_approval', 'ask_who_handles', 'tag_assignee', 'tag_lead', 'clarify', 'answer', 'inform'], { description: 'Counted for each issue, so you can see how often you have asked' }),
      asks_for: opt(arr(str(), { description: 'What it asks for, in the words shown under what the issue waits for. Needed when it waits for several things from different people.' })),
    }), async (args) => {
      checkReason(args.because, args.purpose === 'clarify' || args.purpose === 'answer');
      if (sentCount >= MAX_MESSAGES) throw new Refused('You have already sent enough messages for now. Finish.');
      for (const n of args.about ?? []) if (!board.get(n)) throw new Refused(`There is no issue #${n}.`);
      const target = chatBySlug(args.chat);
      const asks = new Map((args.about ?? []).map((n) => [n, askedFor(board.get(n)!, args, target).map(waitKey)]));
      const shown = args.text.replace(/@[pc]\d+/g, '');
      // Rules have numbers people can see, but only the admin reads them.
      const mark = shown.match(/§\s?\d+/)?.[0];
      const leaked = shown.match(/(?<![\w#])[mcpfwik]\d+(?![\w])/)?.[0] ?? (mark && knowledge.words().paragraphs.some((p) => p.id === mark.replace(/\s/, '')) ? mark : undefined)
        // "Your room is R4" is about a room. "Rule R4" and "(R4)" are not.
        ?? (personIn(target, people)?.admin ? undefined : run.words.rules.find((r) => new RegExp(`\\brules? (\\w+ ){0,2}${r.id}\\b|[(\\[]${r.id}[)\\]]`, 'i').test(shown))?.id);
      if (leaked) throw new Refused(`"${leaked}" means nothing to people. Use names and issue numbers.`);
      const message = await interfaces.send(project, target.id, { text: args.text, ...(args.reply_to && { replyTo: args.reply_to }) });
      sentCount++;
      for (const n of args.about ?? []) {
        links.add(message.id, n);
        board.record(n, { action: 'said', after: { purpose: args.purpose, ...(asks.get(n)!.length && { asks: asks.get(n) }), message: message.id, chat: target.slug, text: message.text, because: args.because } }, { actor: { kind: 'bot' }, source: message.id });
        used(args.because, n);
      }
      return `Sent as ${message.id}.`;
    }),
    tool('react', 'React to a message instead of writing, when that is enough.', obj({ message: str(), emoji: str({ maxLength: 8 }), because }), async (args) => {
      checkReason(args.because);
      await interfaces.react(project, args.message, args.emoji);
      return 'Done.';
    }),

    tool('wake_me', 'Wake yourself up later to look again. Use it for any waiting. If it turns out to be settled by then, nothing happens.', obj({
      after: str({ description: 'A length such as "1 minute" or "2 hours", or a date and time such as "2026-12-23T09:00"' }),
      reason: str({ description: 'What to check and what to do then' }),
      because,
      issue: opt(issueNumber),
      skip_if: opt(oneOf([...SETTLED], { description: 'When the wake-up is no longer needed: the issue is assigned, the details were given, or it is finished' })),
      repeat: opt(bool({ description: 'Repeat at the same interval. Only for lengths of time.' })),
      urgent: opt(bool({ description: 'True to wake even in quiet hours, such as when someone asked to be reminded at a set time' })),
    }), (args) => {
      checkReason(args.because);
      if (args.issue !== undefined && !board.get(args.issue)) throw new Refused(`There is no issue #${args.issue}.`);
      const skipIf = args.skip_if ?? 'never';
      if (skipIf !== 'never' && args.issue === undefined) throw new Refused('skip_if needs an issue number.');
      const same = args.issue !== undefined && skipIf !== 'never' && wakeups.pending(project, chat.id).find((w) => w.issue === args.issue && w.skipIf === skipIf);
      if (same) return `You already have ${same.id} for this, due ${shortTime(same.due, look.timeZone)}: ${same.reason}`;
      const length = duration(args.after);
      const timeZone = validTimeZone(knowledge.setting('time_zone', chat.slug));
      const at = length !== undefined ? new Date(clock.now().getTime() + length) : localTime(args.after, timeZone);
      if (!at) throw new Refused(`"${args.after}" isn't a length of time or a date and time.`);
      if (at.getTime() < clock.now().getTime() - 60_000) throw new Refused('That time has already passed.');
      const due = args.urgent ? at : afterQuietHours(at, knowledge.setting('quiet_hours', chat.slug), timeZone);
      const wake = wakeups.set({ project, interfaceId: chat.id, issue: args.issue ?? null, due, reason: args.reason, skipIf, every: args.repeat ? (length ?? null) : null });
      return `Set ${wake.id} for ${shortTime(wake.due, timeZone)}.`;
    }),
    tool('cancel_wake_up', 'Cancel a wake-up that is no longer needed.', obj({ id: str() }), ({ id }) => { wakeups.cancel(project, id); return 'Cancelled.'; }),

    tool('learn', 'Keep something for future cases, or correct what you already know. Code tells the team, so don\'t announce it in a group yourself.', obj({
      where: str({ description: '"playbook:<kind of issue>": how to handle that kind of issue. "project": true or done everywhere. "chat": only in this chat. "person:p3": about someone registered.' }),
      source: str({ description: `The message it came from, such as "m870"${run.lookingBack ? ', or the issue it was seen in, such as "#42"' : ''}` }),
      add: opt(arr(obj({
        kind: str({ description: `playbook: ${KINDS.playbook.join(', ')}. project: ${KINDS.project.join(', ')}. chat: ${KINDS.chat.join(', ')}. person: ${KINDS.person.join(', ')}. In a playbook, "when" says what issues it covers, "ask" is only for details to ask for (close one that is no longer needed), "cause" is a usual cause with its fix, and "handler" is who usually handles it: only if the team says so, or the same person has had it at least twice.` }),
        key: opt(str({ description: 'A short name such as "payment_ref". A new item with the same kind and key replaces the old one. For someone who isn\'t registered, their ID such as "c17".' })),
        text: str({ description: 'One short general rule or fact, as it will hold from now on, with why if that helps. No story, no submitter\'s name.' }),
        until: opt(str({ description: 'Only for a notice: when it ends, such as "2026-12-23T17:00" or "3 hours"' })),
        team: opt(bool({ description: 'True if people outside the team must not hear it' })),
      }))),
      close: opt(arr(str(), { description: 'IDs of items this replaces, or that are wrong or no longer matter. Also withdraws one that waits for a yes.' })),
      risky: bool({ description: 'True only if it lets someone skip a permission, changes who decides or what money moves, or lets private details out. Asking people for their own details is not risky, nor is being stricter.' }),
      tell: opt(str({ description: 'One short sentence for the team saying what you will do from now on, such as "For missing camp IDs, I will ask for the payment reference." Needed when it changes what you do.' })),
    }), (args) => {
      const place = placeOf(args.where);
      const change = changeFrom(args.source);
      const add = (args.add ?? []).map((item): NewItem => ({ ...item, kind: item.kind as NewItem['kind'], until: item.until ? later(item.until).toISOString() : null }));
      if (add.length === 0 && !args.close?.length) throw new Refused('Give something to add or close.');
      const changesWork = add.some((item) => TOLD.includes(item.kind));
      if (changesWork && !args.tell?.trim()) throw new Refused('This changes what you do, so add "tell": one short sentence for the team.');
      const book = place.startsWith('playbook:') ? place.slice(9) : undefined;
      if (book && add.length > 0 && !knowledge.playbooks().some((p) => p.name === book) && !add.some((item) => item.kind === 'when')) {
        const names = knowledge.playbooks().map((p) => p.name);
        throw new Refused(`There is no playbook "${book}" yet. ${names.length ? `If one of these covers it, use that: ${names.join(', ')}. Otherwise start` : 'Start'} it with a "when" item saying in plain words which issues it covers.`);
      }
      // Being given one issue doesn't make someone the usual person for it.
      if (book && run.lookingBack && add.some((item) => item.kind === 'handler') && !change.onWordOf) {
        const counts = new Map<string, number>();
        for (const issue of board.list({ label: book })) if (issue.assignee) counts.set(issue.assignee, (counts.get(issue.assignee) ?? 0) + 1);
        if (Math.max(0, ...counts.values()) < 2) throw new Refused('Nobody has handled this kind of issue twice yet, so there is no usual handler. Leave that item out.');
      }
      const agreed = mayConfirm(change.onWordOf, people, knowledge);
      const risky = agreed ? [] : add.filter((item) => isRisky(item, args.risky));
      const safe = add.filter((item) => !risky.includes(item));
      if (risky.length > 0 && !args.tell?.trim()) throw new Refused('This needs someone\'s yes, so add "tell": one short sentence saying what you would do from now on.');
      const how = { observed: change.source?.startsWith('#') ?? false };
      // What a risky item would replace stays in effect until it is agreed.
      const before = new Set(knowledge.items(place).map((item) => item.id));
      const saved = risky.length === add.length && risky.length > 0 ? { added: [], closed: [] } : knowledge.remember(place, { add: safe, close: risky.length > 0 ? [] : args.close ?? [] }, change, how);
      const { closed } = saved;
      const added = saved.added.filter((item) => !before.has(item.id));
      const known = saved.added.filter((item) => before.has(item.id));
      const waiting = risky.length === 0 ? [] : knowledge.remember(place, { add: risky }, change, { ...how, proposed: true, replaces: args.close ?? [] }).added;
      const done = [added.length ? `Saved ${added.map((i) => i.id).join(', ')}` : '', closed.length ? `closed ${closed.map((i) => i.id).join(', ')}` : '', known.length ? `you already knew ${known.map((i) => i.id).join(', ')}` : ''].filter(Boolean);
      if (waiting.length > 0) {
        run.toConfirm.push({ item: waiting[0]!.id, tell: args.tell!.trim(), by: change.onWordOf ?? null, source: change.source ?? '' });
        done.push(`${waiting.map((i) => i.id).join(', ')} is NOT in effect: it needs a yes from ${confirmers(people, knowledge).map((p) => p.name).join(' or ')}. They are being asked automatically, so don't ask them yourself`);
      }
      // The team hears about what changes, not about notes on causes, nor about a step made clearer while looking back.
      const refined = run.lookingBack && added.length > 0 && added.every((item) => closed.some((old) => old.kind === item.kind && old.key === item.key));
      // Nor that it dropped something, when it was told to right there.
      const toldHere = teamPlace(interfaces.list(project), knowledge)?.id === chat.id && !run.lookingBack;
      const matters = added.some((item) => TOLD.includes(item.kind)) || (added.length === 0 && !toldHere && closed.some((item) => TOLD.includes(item.kind)));
      if (args.tell?.trim() && waiting.length === 0 && matters && !refined && (place === 'project' || place.startsWith('playbook:'))) run.learned.push({ item: (added[0] ?? closed[0])!.id, tell: args.tell.trim() });
      // What people wrote beats what was learned, so the same thing would happen again.
      const written = changesWork && !run.lookingBack ? behind(args.source) : [];
      if (written.length > 0) done.push(`What you did there rested on what the admin wrote: ${written.join(' and ')}. If those words still ask for it, what you just learned changes nothing: ${drafting ? 'say which words they are, and work out a change to them' : 'use tell_admin'}`);
      return text(`${done.join('. ')}.`, { learned: added.map((i) => i.id) });
    }),
    tool('confirm_learning', 'Record the answer about something that is waiting for a yes. The source must be the message of someone who may agree to it.', obj({
      id: str({ description: 'The waiting item, such as "k12"' }), source, yes: bool({ description: 'True only if they clearly said it is for every case' }),
    }), (args) => {
      const change = changeFrom(args.source);
      if (args.yes && !mayConfirm(change.onWordOf, people, knowledge)) throw new Refused('Only the admin, or someone named in the settings, can agree to this.');
      if (!args.yes && !people.get(change.onWordOf ?? '')?.team) throw new Refused('Only a team member can answer this.');
      const item = knowledge.confirm(args.id, args.yes, change);
      return args.yes ? `In effect as ${item.id}.` : 'Dropped.';
    }),
    tool('leave_question', 'Leave a question for someone on the team, to be asked at a good time. Use it when an answer would help future cases and nothing you have answers it.', obj({
      to: str({ description: 'The person\'s ID, such as "p2"' }), question: str(), issue: opt(issueNumber),
    }), (args) => {
      const person = people.get(args.to);
      if (!person?.team) throw new Refused('Questions like this go to the team.');
      const chats = interfaces.list(project).filter(interfaces.live);
      const target = chatWith(person, chats) ?? teamPlace(chats, knowledge) ?? (person.admin ? ownLine(chats, interfaces) : undefined) ?? chat;
      const timeZone = validTimeZone(knowledge.setting('time_zone', target.slug));
      const wake = wakeups.set({ project, interfaceId: target.id, issue: args.issue ?? null, due: afterQuietHours(clock.now(), knowledge.setting('quiet_hours', target.slug), timeZone), reason: `Looking back, you wanted to ask ${person.name} (${person.id}): ${args.question}`, skipIf: 'never' });
      return `It will be asked in ${target.slug} (${wake.id}).`;
    }),
    tool('tell_admin', 'Tell the admin that something they wrote caused a mistake, is unclear or is missing. You never change their words yourself.', obj({
      words: opt(str({ description: 'The mark of the paragraph or rule it is about, such as "§3" or "R4"' })), problem: str({ description: 'What happened and what they could change, in one or two sentences' }),
    }), (args) => {
      const all = knowledge.words();
      const found = args.words === undefined ? undefined : [...run.words.paragraphs, ...run.words.rules, ...all.paragraphs, ...all.rules].find((w) => w.id === args.words);
      if (args.words !== undefined && !found) throw new Refused(`There is no paragraph or rule marked "${args.words}" here.`);
      run.toAdmin.push(`${args.problem.trim()}${found ? `\n\nThe words behind it: ${restingLine(found, nameOf)}` : ''}`);
      return 'They will be told.';
    }),
    tool('read_skill', 'Read how to do something well, before you do it. Give a skill\'s name, or one of its other pages as "skill/page.md".', obj({ name: str() }), ({ name }) => {
      const [first, page = 'SKILL.md'] = name.split('/') as [string, string | undefined];
      const skill = run.skills.find((s) => s.name === first);
      if (!skill) throw new Refused(`There is no skill "${first}" here.${run.skills.length ? ` You have: ${run.skills.map((s) => s.name).join(', ')}.` : ''}`);
      const content = skill.pages[page];
      if (!content) throw new Refused(`"${first}" has no page "${page}". It has: ${Object.keys(skill.pages).join(', ')}.`);
      return content;
    }),
    tool('draft_instructions', 'Write or change the draft of the instruction sets and rule sets, and keep your notes on what the admin wants. The draft is kept until it is accepted or thrown away, and nothing in it is in effect. "open" with "draft" shows it in full.', obj({
      write: opt(arr(obj({ path: str({ description: 'Such as "instructions.md" or "interfaces/support-group/rules.md"' }), text: str({ description: 'The whole text. Empty removes it.' }) }), { description: 'New texts, or ones to write again from the start' })),
      edit: opt(arr(obj({ path: str(), old: str({ description: 'The exact words there now, without the paragraph\'s mark, and enough of them to be found only once' }), new: str() }), { description: 'Smaller changes, to what is in the draft or in effect now' })),
      leave: opt(arr(str(), { description: 'Texts to take out of the draft, so they stay as they are now' })),
      assumed: opt(arr(str(), { description: 'Everything you decided without being told, each in a few plain words. Replaces the earlier list.' })),
      notes: opt(str({ description: 'What they are after, what is settled, what is still open and what to ask next. Only you see this. Replaces the earlier notes.' })),
    }), ({ write = [], edit = [], leave = [], assumed, notes }) => {
      const docs: Record<string, string | null> = {};
      // Paragraph marks are only how the texts are shown to the AI. Any other "§" is the admin's own.
      const marks = new Set(knowledge.words().paragraphs.map((p) => p.id));
      const clean = (words: string) => words.replace(/^(\s*)(§\d+) /gm, (all, lead: string, mark: string) => (marks.has(mark) ? lead : all));
      for (const path of leave) docs[path] = null;
      for (const { path, text: content } of write) docs[path] = clean(content);
      const before = knowledge.draft();
      for (const { path, old: marked, new: changed } of edit) {
        const old = clean(marked);
        const now = docs[path] ?? before?.docs[path] ?? knowledge.read(path);
        if (!now) throw new Refused(`There is no "${path}" to change. Use write.`);
        const times = old ? now.split(old).length - 1 : 0;
        if (times !== 1) throw new Refused(`In "${path}", those words were found ${times} times, so nothing was saved. It says:\n${now}`);
        docs[path] = now.replace(old, () => clean(changed));
      }
      const draft = knowledge.saveDraft({ docs, ...(assumed && { assumed }), ...(notes !== undefined && { notes }) });
      const paths = Object.keys(draft.docs).sort();
      if (paths.length === 0) return 'Your notes are saved. Nothing is written in the draft yet.';
      const chats = interfaces.list(project).map((c) => c.slug);
      const written = (path: string) => draft.docs[path] ?? knowledge.read(path);
      const problems = [
        ...advice(paths, written), ...unknownNames(paths, written, interfaces.list(project).flatMap((c) => [c.name, c.slug]), people.list().filter((p) => p.team).map((p) => p.name)),
        ...notAdded(paths, chats).map((c) => `There is no interface "${c}" yet. What is written for it applies once one is added under that name.`),
      ];
      return [`The draft changes ${paths.join(', ')}. None of it is in effect${draft.shownIn ? '' : ', and the admin has not seen it like this'}.`, ...(problems.length ? ['Look at these again:', ...problems.map((p) => `- ${p}`)] : [])].join('\n');
    }),
    tool('show_draft', 'Show the admin exactly what the draft would change. Code writes it, so don\'t repeat it. They can only accept what they were shown.', obj({}), async () => {
      const draft = knowledge.draft();
      if (!draft || Object.keys(draft.docs).length === 0) throw new Refused('There is nothing in the draft to show.');
      if (draft.shownIn) return `They have already seen exactly this, in ${draft.shownIn}.`;
      const text = draft.seen
        ? `# Draft, what is different now\n\n${sinceSeen(draft, draft.seen, knowledge.read, nameOf)}\n\n---\n\nThe rest is as you saw it. Ask me for all of it if you want to read it again. Nothing changes until you accept it.`
        : `# Draft\n\n${draftText(draft, knowledge.read, nameOf)}\n\n---\n\nNothing changes until you accept it.`;
      const message = await interfaces.send(project, chat.id, { text });
      if (!knowledge.draftShown(message.id, draft.stamp)) return `Sent as ${message.id}, but the draft was changed while it was being sent. Show it again before asking.`;
      return `Sent as ${message.id}. They have now seen all of it. Ask, in a short message, whether it is right.`;
    }),
    tool('finish_draft', 'Put the draft into effect, or throw it away, because the admin clearly said so after seeing it.', obj({
      source: str({ description: 'Their message, such as "m870"' }), accept: bool({ description: 'True to put it into effect, false to throw it away' }),
    }), (args) => {
      const change = changeFrom(args.source);
      if (!args.accept) { knowledge.dropDraft(change); return 'Thrown away. The instructions are as they were.'; }
      return `In effect now: ${knowledge.acceptDraft(change).join(', ')}. The older versions are kept. You still see the old ones until you are next woken.`;
    }),
  ].filter((t) => (run.lookingBack ? LOOKING_BACK : TAKING_PART).includes(t.name) || BOTH.includes(t.name) || (withAdmin && t.name === 'my_records') || (!withAdmin && t.name === 'tell_admin')
    || (drafting && DRAFTING.includes(t.name)) || (t.name === 'read_skill' && run.skills.length > 0));
}

const DRAFTING = ['draft_instructions', 'show_draft', 'finish_draft'];
const BOTH = ['search', 'open', 'update_memory', 'learn'];
/** Looking back can't write in a chat, react, or change the board. */
const LOOKING_BACK = ['leave_question', 'tell_admin'];
const TAKING_PART = ['create_issue', 'update_issue', 'send_message', 'react', 'wake_me', 'cancel_wake_up', 'confirm_learning'];
