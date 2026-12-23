// The log of an issue, told in sentences. Code wrote the log, so nothing here is the AI's own account of what it did.
import type { Issue, LogEntry, Wait } from '../board/index.ts';
import { firstName, listed } from '../shared/names.ts';
import type { Who } from './present.ts';

type Named = (id: string) => Who;

export type Activity = {
  id: number;
  at: string;
  /** 'assistant' for the bot, 'system' for code acting on its own. */
  by: { kind: 'assistant' | 'system' } | { kind: 'person'; who: Who };
  /** Follows the name: "assigned this to Tunde". */
  did: string;
  /** Whose word the assistant acted on. */
  wordOf: Who | null;
  /** The words of a note. */
  note: string | null;
  /** Shown before "Show all". */
  main: boolean;
  /** Whether it can be undone, judged again when someone tries. */
  undo: boolean;
};

const CLOSED: Record<NonNullable<Issue['closeReason']>, string> = { duplicate: 'as a duplicate', withdrawn: 'because it was taken back', not_an_issue: 'because it is not an issue', no_reply: 'because nobody replied' };
/** `them` is who was asked, or empty when the log doesn't say. */
const SAID: Record<string, (them: string) => string> = {
  ask_details: (them) => `asked ${them}for details`, remind_details: (them) => `reminded ${them || 'them '}of the details`, ask_approval: (them) => `asked ${them}for approval`, ask_who_handles: () => 'asked who can take this',
  tag_assignee: () => 'told whoever has it', tag_lead: () => 'told the team lead', clarify: () => 'asked what was meant', answer: () => 'answered', inform: () => 'passed on news',
};
const FIELDS: Record<string, string> = { title: 'changed the title', description: 'changed the description', labels: 'changed the labels', submitter: 'changed who reported it', resolution: 'changed what fixed it' };
/** What a finished or reopened issue changes along the way needs no line of its own. */
const FOLLOWS = ['closeReason', 'duplicateOf', 'resolution', 'status'];

/** `finished` is whether the issue is resolved or closed now: then it is reopened first, and nothing on it can be undone. */
export function activity(log: LogEntry[], who: Named, reporter: Who, finished: boolean): Activity[] {
  const batches = new Map<number, LogEntry[]>();
  // The assistant's memory is its own, and isn't shown on the page.
  for (const entry of log) if (entry.action !== 'memory') batches.set(entry.batch, [...(batches.get(entry.batch) ?? []), entry]);
  return [...batches.values()].map((entries) => {
    const [first] = entries as [LogEntry, ...LogEntry[]];
    const { actor, onWordOf } = first.change;
    const { did, main } = told(entries, who, reporter);
    return {
      id: first.id, at: first.at, by: actor.kind === 'person' ? { kind: 'person', who: who(actor.personId) } : { kind: actor.kind === 'bot' ? 'assistant' : 'system' },
      did, main, wordOf: actor.kind === 'bot' && onWordOf ? who(onWordOf) : null,
      note: first.action === 'note' ? String(first.after) : null, undo: first.action === 'changed' && !finished && !finishes(entries),
    };
  });
}

/** Resolving, closing and reopening are taken back with Reopen, so people can be told. Undo is only for the first seconds. */
const finishes = (entries: LogEntry[]) => entries.some((e) => e.field === 'status' && [e.before, e.after].some((s) => s === 'resolved' || s === 'closed'));

function told(entries: LogEntry[], who: Named, reporter: Who): { did: string; main: boolean } {
  const [first] = entries as [LogEntry, ...LogEntry[]];
  if (first.action === 'opened') return { did: 'opened this', main: true };
  if (first.action === 'note') return { did: 'left a note', main: true };
  if (first.action === 'file') return first.field ? { did: 'described a file', main: false } : { did: `added ${(first.after as { name: string }).name}`, main: false };
  if (first.action === 'said') {
    const { purpose, asks = [] } = first.after as { purpose: string; asks?: string[] };
    const them = listed([...new Set(asks.map((key) => { const from = key.split('|')[2]; return firstName(from ? who(from) : reporter); }))]);
    return { did: SAID[purpose]?.(them && `${them} `) ?? 'sent a message', main: true };
  }
  if (first.action === 'link') { const { number, linked } = first.after as { number: number; linked: boolean }; return { did: `${linked ? 'linked' : 'unlinked'} #${number}`, main: false }; }

  const of = (field: string) => entries.find((e) => e.field === field);
  const status = of('status');
  const assignee = of('assignee');
  const parts: string[] = [];
  let main = false;
  const important = (text: string) => { parts.push(text); main = true; };

  if (status?.after === 'resolved') important('resolved this');
  else if (status?.after === 'closed') {
    const original = of('duplicateOf')?.after as number | null | undefined;
    important(original ? `closed this as a duplicate of #${original}` : `closed this ${CLOSED[(of('closeReason')?.after ?? 'not_an_issue') as keyof typeof CLOSED]}`);
  } else if (status && (status.before === 'resolved' || status.before === 'closed')) important('reopened this');
  if (assignee) important(assignee.after && first.change.actor.kind === 'person' && first.change.actor.personId === assignee.after ? 'took this' : assignee.after ? `assigned this to ${firstName(who(assignee.after as string))}` : `took this off ${firstName(who(assignee.before as string))}`);
  if (of('approvedBy')?.after) important('marked it approved');
  const urgent = of('urgent');
  if (urgent) important(urgent.after ? 'marked this urgent' : 'took off urgent');

  const helpers = of('helpers');
  if (helpers) {
    const [before, after] = [helpers.before, helpers.after] as [string[], string[]];
    const { actor } = first.change;
    const names = (ids: string[], without: string[]) => listed(ids.filter((id) => !without.includes(id) && !(actor.kind === 'person' && actor.personId === id)).map((id) => firstName(who(id))));
    if (actor.kind === 'person' && after.includes(actor.personId) !== before.includes(actor.personId)) parts.push(after.includes(actor.personId) ? 'is helping' : 'stopped helping');
    if (names(after, before)) parts.push(`added ${names(after, before)} to help`);
    if (names(before, after)) parts.push(`took ${names(before, after)} off helping`);
  }

  const finished = status?.after === 'resolved' || status?.after === 'closed';
  for (const { field, before, after } of entries) {
    const [, list, name] = field?.match(/^(detail|waiting):([\s\S]*)$/) ?? [];
    if (list === 'detail') parts.push(after === null ? `removed "${name}"` : before === null ? `added "${name}"` : (after as { confirmedBy: string | null }).confirmedBy && !(before as { confirmedBy: string | null }).confirmedBy ? `confirmed "${name}"` : `changed "${name}"`);
    // Ending a wait goes without saying when the issue is finished, the detail arrived or it was approved.
    else if (list === 'waiting' && after !== null && before === null) parts.push((after as Wait).kind === 'approval' ? 'noted that this needs approval' : `noted that this waits for "${name}"`);
    else if (list === 'waiting' && after === null && !finished && !of(`detail:${name}`)?.after && !of('approvedBy')?.after) parts.push(`noted that this no longer waits for "${name}"`);
    else if (list === 'waiting' && after !== null) parts.push(`changed who "${name}" is awaited from`);
    else if (field && FIELDS[field] && !(status && FOLLOWS.includes(field))) parts.push(FIELDS[field]!);
  }
  const text = listed(parts) || 'changed this';
  return { did: first.action === 'undo' ? `undid a change: ${text}` : text, main };
}
