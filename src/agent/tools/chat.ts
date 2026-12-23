// Writing in chats, and coming back later.
import type { AgentTool } from '@earendil-works/pi-agent-core';
import { arr, bool, int, obj, oneOf, opt, str } from '@earendil-works/pi-schema';
import { findWaits, waitKey, waitName, type Issue, type Wait } from '../../board/index.ts';
import type { Interface } from '../../interfaces/index.ts';
import { Refused } from '../../shared/change.ts';
import { afterQuietHours, duration, localTime, shortTime, validTimeZone } from '../../shared/time.ts';
import { SETTLED } from '../../wakeups/index.ts';
import { personIn } from '../places.ts';
import { because, issueNumber, kit, type RunContext } from './kit.ts';

const MAX_MESSAGES = 5;
/** Which kind of wait a message asks about, so the board can count how often someone was asked. */
const ASKS: Record<string, 'detail' | 'approval'> = { ask_details: 'detail', remind_details: 'detail', ask_approval: 'approval' };

export function chatTools(run: RunContext): AgentTool<any>[] {
  const { project, chat, interfaces, board, knowledge, sight, people, wakeups, clock, links, look } = run;
  const { checkReason, used, chatBySlug, tool, withAdmin } = kit(run);
  let sentCount = 0;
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

  return [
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
      if (!sight.message(args.message)) throw new Refused(`There is no message ${args.message} in this chat.`);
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
    tool('cancel_wake_up', 'Cancel a wake-up that is no longer needed.', obj({ id: str() }), ({ id }) => {
      if (!wakeups.pending(project, withAdmin ? undefined : chat.id).some((w) => w.id === id)) throw new Refused(`There is no wake-up ${id} waiting here.`);
      wakeups.cancel(project, id);
      return 'Cancelled.';
    }),
  ];
}
