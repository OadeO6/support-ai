// Turns stored records into the short text the AI reads.
import { readable, type Detail, type Issue, type IssueFile, type LogEntry, type Wait } from '../board/index.ts';
import type { Contact, Message } from '../interfaces/index.ts';
import type { Pdf } from '../media/index.ts';
import { docTitle, type Knowledge, type MemoryItem, type Place, type Words } from '../knowledge/index.ts';
import type { People } from '../projects/index.ts';
import { shortTime } from '../shared/time.ts';
import type { Sight } from './sight.ts';
import type { Resting, Run } from './store.ts';

/** Everything typed by people passes through here, so nobody can fake a line, a tag or someone's name. */
export const plain = (text: string, max = 4000) => {
  const flat = text.replace(/</g, '‹').replace(/>/g, '›').replace(/\s*[\r\n\u2028\u2029]+\s*/g, ' ⏎ ').trim();
  return flat.length > max ? `${flat.slice(0, max)}… [cut, ${flat.length} characters]` : flat;
};
/** The same for a text whose lines and indentation matter. Every line is marked, so none can pass for something else. */
const asWritten = (text: string) => text.split(/\r?\n|[\r\u2028\u2029]/).map((line) => `    | ${line.replace(/</g, '‹').replace(/>/g, '›')}`.trimEnd()).join('\n');
const plainName = (name: string) => name.replace(/[()[\]<>@#:|\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Unknown';

export const who = (contact: Contact) =>
  contact.person ? `${plainName(contact.name)} (${contact.person.id}${contact.person.team ? ', team' : ''})` : `${plainName(contact.name)} (${contact.id})`;

/** Shows '@c17' as '@Ada (c17)'. */
const withNames = (text: string, contact: (id: string) => Contact | undefined) =>
  text.replace(/@(c[1-9]\d*)\b/g, (token, id: string) => { const c = contact(id); return c ? `@${who(c)}` : token; });

export type Looks = {
  timeZone: string;
  contact: (id: string) => Contact | undefined;
  issuesOf: (messageId: string) => number[];
  /** Memory items a message of the bot's told the team about. */
  learnedIn: (messageId: string) => string[];
};

export function messageLine(message: Message, look: Looks): string {
  const issues = [...look.issuesOf(message.id).map((n) => ` #${n}`), ...look.learnedIn(message.id).map((id) => ` about ${id}`)].join('');
  const parts = [
    `[${message.id}${issues} ${shortTime(message.at, look.timeZone)}]`,
    message.from ? who(message.from) : 'You',
    ...(message.replyTo ? [`replying to ${message.replyTo}`] : []),
  ];
  const extra = [
    ...(message.voice ? ['[voice note, which you can\'t hear]'] : []),
    ...message.files.map((f) => `[file ${f.id}: ${plain(f.name, 80)}]`),
    ...message.reactions.map((r) => `[${r.by ? who(r.by) : 'you'} reacted ${plain(r.emoji, 8)}]`),
    ...(message.edited ? ['[edited]'] : []),
  ].join(' ');
  const body = message.deleted ? '[deleted]' : plain(withNames(message.text, look.contact));
  return `${parts.join(' ')}: ${[body, extra].filter(Boolean).join(' ')}`;
}

export function pdfText(id: string, name: string, pdf: Pdf, max: number): string {
  const pages = pdf.text.map((text, i) => `page ${i + 1}: ${text ? plain(text, max) : '[no text, probably a scan]'}`).join('\n');
  const shown = pages.length > max ? `${pages.slice(0, max)}… [cut. Open a page to see it]` : pages;
  return `${id} ${plain(name, 80)}, ${pdf.pages} page${pdf.pages === 1 ? '' : 's'}. Its text:\n${shown}`;
}

const personName = (people: People, id: string) => { const p = people.get(id); return p ? `${plainName(p.name)} (${p.id})` : id; };

export function issueLine(issue: Issue, people: People): string {
  return [
    `#${issue.number}`, plain(issue.title, 120), ...(issue.labels.length ? [`labels: ${issue.labels.map((l) => plain(l, 60)).join(', ')}`] : []),
    issue.status === 'closed' ? `closed as ${issue.closeReason}${issue.duplicateOf ? ` of #${issue.duplicateOf}` : ''}` : issue.status,
    `from ${plainName(issue.submitter.name)}${issue.submitter.id ? ` (${issue.submitter.id})` : ''}`,
    issue.assignee ? `with ${personName(people, issue.assignee)}` : 'nobody assigned',
    ...(issue.helpers.length ? [`helped by ${issue.helpers.map((h) => personName(people, h)).join(', ')}`] : []),
    ...(issue.waiting.length ? [`waiting for: ${issue.waiting.map((w) => plain(w.what, 200)).join(', ')}`] : []),
    ...(issue.approval !== 'none' ? [`approval ${issue.approval}${issue.approvedBy ? ` by ${personName(people, issue.approvedBy)}` : ''}`] : []),
    ...(issue.urgent ? ['urgent'] : []),
  ].join(' | ');
}

/** A step or fact counts as proven once it has been used on this many issues that ended well. */
const PROVEN = 3;

export function itemLine(item: MemoryItem, timeZone: string): string {
  const marks = [
    item.source, ...(item.claim ? ['claim'] : []), ...(item.team ? ['team only'] : []),
    ...(item.until ? [`until ${shortTime(item.until, timeZone)}`] : []),
    ...(item.place.startsWith('playbook:') && item.kind !== 'when' ? [item.worked >= PROVEN ? `proven, worked ${item.worked} times` : item.used ? `new, used ${item.used}, worked ${item.worked}` : 'new'] : []),
  ];
  return `${item.id} ${item.kind}${item.key ? ` ${plain(item.key, 60)}` : ''}: ${plain(item.text, 400)} [${marks.join(', ')}]`;
}

/** What the team had it drop, so it doesn't learn it again. */
export const droppedLine = (sight: Pick<Sight, 'dropped'>, place: Place) => {
  const gone = sight.dropped(place);
  return gone.length ? [`Dropped before, so don't bring back: ${gone.map((i) => `"${plain(i.text, 120)}"`).join(', ')}`] : [];
};

/** What people wrote for this kind of issue comes first, because it wins over what the bot learned. */
export function playbookText(name: string, { knowledge, sight, look: { timeZone } }: { knowledge: Knowledge; sight: Pick<Sight, 'dropped'>; look: Pick<Looks, 'timeZone'> }): string {
  const written = knowledge.read(`playbooks/${name}/SKILL.md`);
  const learned = knowledge.items(`playbook:${name}`);
  const order = ['when', 'ask', 'check', 'cause', 'handler', 'approval', 'avoid'];
  const steps = [...learned].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((item) => itemLine(item, timeZone));
  return [
    `Playbook ${name}${knowledge.locked(`playbook:${name}`) ? ' (locked by the admin)' : ''}`,
    ...(written ? [`Written by the admin. This wins over what you learned:\n${written.trim()}`] : []),
    ...(steps.length ? [`${written ? 'What you learned:\n' : ''}${steps.join('\n')}`] : []),
    ...droppedLine(sight, `playbook:${name}`),
  ].join('\n');
}

/** Someone's word stays a claim until the team confirms it. Code knows whose word it is, so the AI never has to say. */
const detailLine = (d: Detail, from: (source: string) => Contact | null | undefined, nameOf: (id: string) => string) => {
  const source = d.from?.startsWith('m') ? from(d.from) : undefined;
  const marks = [
    d.from ?? (d.by ? `set by ${nameOf(d.by)} on the board` : 'you'),
    ...(d.confirmedBy ? [`confirmed by ${nameOf(d.confirmedBy)}`] : d.by || source?.person?.team ? [] : ['claim']),
    ...(d.team ? ['team only'] : []),
  ];
  return `detail ${plain(d.label, 60)}: ${plain(d.value, 500)} [${marks.join(', ')}]`;
};
const waitLine = (w: Wait, nameOf: (id: string) => string, timeZone: string) =>
  `${{ detail: 'still needed', approval: 'needs approval', other: 'waiting for' }[w.kind]}: ${plain(w.what, 200)}${w.who ? `, from ${nameOf(w.who)}` : w.kind === 'detail' ? ', from whoever reported it' : ''} [since ${shortTime(w.since, timeZone)}${w.asked ? `, asked ${w.asked}×, last ${shortTime(w.lastAsked!, timeZone)}` : ''}]`;

/** The issue with its full memory. Facts the board and log already hold are filled in here, never remembered by the AI. */
export function issueView(input: { issue: Issue; memory: MemoryItem[]; log: LogEntry[]; notes: { by: string; text: string }[]; files: IssueFile[]; referredBy: number[]; people: People; look: Pick<Looks, 'timeZone' | 'contact'>; /** Who stands behind a source. */ from: (source: string) => Contact | null | undefined }): string {
  const { issue, memory, log, people, look } = input;
  const { timeZone } = look;
  const nameOf = (id: string) => { const contact = look.contact(id); return contact ? who(contact) : /^p\d+$/.test(id) ? personName(people, id) : plain(id, 80); };
  const lines = [issueLine(issue, people)];
  // In full, because the bot gives back the whole text when it changes something in it.
  if (issue.description.length) lines.push(`description:\n${asWritten(readable(issue.description))}`);
  for (const person of new Set(issue.description.flatMap((w) => (w.by ? [w.by] : [])))) lines.push(`  ${personName(people, person)} wrote in it, so keep word for word: ${issue.description.filter((w) => w.by === person).map((w) => `"${plain(w.text, 8000)}"`).join(', ')}`);
  lines.push(...issue.details.map((d) => detailLine(d, input.from, nameOf)), ...issue.waiting.map((w) => waitLine(w, nameOf, timeZone)));
  for (const item of memory) {
    lines.push(itemLine(item, timeZone));
  }
  const said = new Map<string, { count: number; last: string; at: string }>();
  for (const entry of log) {
    if (entry.action !== 'said') continue;
    const { purpose, message } = entry.after as { purpose: string; message: string };
    said.set(purpose, { count: (said.get(purpose)?.count ?? 0) + 1, last: message, at: entry.at });
  }
  if (said.size) lines.push(`you said: ${[...said].map(([purpose, s]) => `${purpose} ×${s.count}, last ${s.last} at ${shortTime(s.at, timeZone)}`).join(' | ')}`);
  for (const note of input.notes) lines.push(`team note by ${personName(people, note.by)}: ${plain(note.text, 400)} [team only]`);
  if (input.files.length) lines.push(`files: ${input.files.map((f) => `${f.id} ${plain(f.name, 80)}${f.summary ? ` (${plain(f.summary, 160)})` : ''}`).join(', ')}`);
  if (input.referredBy.length) lines.push(`referred to by: ${input.referredBy.map((n) => `#${n}`).join(', ')}`);
  return lines.join('\n  ');
}

/** The admin's words that `because` names, so a record stays true after the text has changed. */
export const restingOn = (because: unknown, words: Words): Resting[] => (typeof because === 'string' ? because.split(/[,;\s]+/) : []).flatMap((id) => {
  const found = [...words.paragraphs, ...words.rules].find((w) => w.id === id);
  return found ? [{ id, path: found.path, text: found.text }] : [];
});
/** Also read by the admin, so it looks the way they wrote it. */
export const restingLine = ({ path, text }: Resting, nameOf: (slug: string) => string | undefined) => `"${text.replace(/\s+/g, ' ').slice(0, 600)}${text.length > 600 ? '…' : ''}" (${docTitle(path, nameOf)})`;

/** One earlier run, short enough to read several at once. */
export function runText(run: Run, where: string, timeZone: string, nameOf: (slug: string) => string | undefined): string {
  const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);
  const news = run.saw.match(/<new>\n([\s\S]*?)\n<\/new>/)?.[1] ?? run.saw;
  return [
    `${shortTime(run.startedAt, timeZone)}, ${where}`, `New to you:\n${cut(news, 1500)}`,
    ...run.steps.map((s) => `- ${s.tool} ${cut(JSON.stringify(s.args), 400)}${s.refused ? ` REFUSED: ${cut(s.result, 200)}` : ''}${s.words?.length ? ` RESTED ON ${s.words.map((w) => `${w.id} ${restingLine(w, nameOf)}`).join(' and ')}` : ''}`),
    `Your note: ${cut(run.note, 600) || 'none'}${run.error ? ` Error: ${cut(run.error, 200)}` : ''}`,
  ].join('\n');
}
