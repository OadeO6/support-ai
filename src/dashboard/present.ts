// Turns what the modules store into what a page shows: names instead of IDs, and only what the team may see.
import type { App } from '../app.ts';
import { waitName, type Detail, type Issue, type IssueFile, type Wait } from '../board/index.ts';
import type { Project } from '../projects/index.ts';
import { activity, type Activity } from './activity.ts';

/** Someone on a page. `id` is a person 'p3' or a chat contact 'c17', and null for words such as "the bank". */
export type Who = { id: string | null; name: string };
export type WaitShown = Pick<Wait, 'kind' | 'what' | 'since' | 'asked' | 'lastAsked'> & { /** What to call it when ending it: the same words can be awaited from two people. */ name: string; who: Who; /** Whoever reported the issue. */ reporter: boolean; late: boolean };

export type Card = Pick<Issue, 'number' | 'title' | 'status' | 'closeReason' | 'labels' | 'urgent' | 'approval' | 'version' | 'createdAt' | 'updatedAt'> & {
  reporter: Who;
  assignee: Who | null;
  helpers: Who[];
  waiting: WaitShown[];
  files: number;
};

export type DetailShown = Pick<Detail, 'label' | 'value' | 'team' | 'at'> & {
  by: Who | null;
  confirmedBy: Who | null;
  /** Where it was read. Null when someone typed it on the page. */
  source: { file: string } | { said: Who; at: string } | null;
};
export type FileShown = Pick<IssueFile, 'id' | 'name' | 'mime' | 'at' | 'summary'> & { summaryBy: Who | null };
export type IssueLink = Pick<Issue, 'number' | 'title' | 'status'>;
/** `why` is one line, and null when nobody said. A duplicate stays linked for as long as it is one. */
export type Related = IssueLink & { why: string | null; removable: boolean };
export type FullIssue = Card & Pick<Issue, 'description' | 'resolution'> & {
  details: DetailShown[];
  attachments: FileShown[];
  approvedBy: Who | null;
  duplicateOf: IssueLink | null;
  related: Related[];
  /** The interface it was reported in, or null when it was made on this page. */
  from: { interface: string } | null;
  activity: Activity[];
};

/** Three days without what an issue waits for is too long. */
const LATE_AFTER = 3 * 86_400_000;

/** What is kept as the reason when someone links two issues on the page, which asks for none. */
export const LINKED_BY_TEAM = 'Linked by the team';

export function presenter(app: App, project: Project) {
  const people = app.projects.people(project.id);
  const board = app.board(project.id);
  const knowledge = app.knowledge(project.id);

  /** Someone met in a chat is shown as the person they are linked to, so one human is never two people on the page. */
  const who = (id: string | null, name = ''): Who => {
    const contact = id?.startsWith('c') ? app.interfaces.contact(project.id, id) : undefined;
    const person = contact?.person ?? (id === null ? undefined : people.get(id));
    if (person) return { id: person.id, name: person.name };
    if (contact) return { id: contact.id, name: contact.name || name };
    return { id: null, name: name || id || 'Someone' };
  };

  const waits = (issue: Issue): WaitShown[] => issue.waiting.map(({ kind, what, who: from, since, asked, lastAsked }) => ({
    name: waitName({ kind, what, who: from }), kind, what, since, asked, lastAsked, reporter: from === null, late: app.clock.now().getTime() - Date.parse(since) >= LATE_AFTER,
    who: from === null ? who(issue.submitter.id, issue.submitter.name) : who(from),
  }));

  const card = (issue: Issue, files: number): Card => ({
    number: issue.number, title: issue.title, status: issue.status, closeReason: issue.closeReason, labels: issue.labels, urgent: issue.urgent, approval: issue.approval,
    version: issue.version, createdAt: issue.createdAt, updatedAt: issue.updatedAt, files,
    reporter: who(issue.submitter.id, issue.submitter.name), assignee: issue.assignee ? who(issue.assignee) : null, helpers: issue.helpers.map((h) => who(h)), waiting: waits(issue),
  });
  const cards = (issues: Issue[]): Card[] => {
    const files = board.fileCounts();
    return issues.map((issue) => card(issue, files.get(issue.number) ?? 0));
  };

  const link = (number: number): IssueLink | undefined => {
    const issue = board.get(number);
    return issue && { number, title: issue.title, status: issue.status };
  };
  /** What the bot's memory or the team links it to, in either direction, and what was closed as a duplicate of it. */
  const related = (issue: Issue): Related[] => {
    const found = new Map<number, Pick<Related, 'why' | 'removable'>>();
    const refs = (from: number, to?: number) => { for (const { kind, key, text } of knowledge.items(`issue:${from}`)) if (kind === 'ref' && /^#\d+$/.test(key ?? '') && (to === undefined || key === `#${to}`)) found.set(to === undefined ? Number(key!.slice(1)) : from, { why: text === LINKED_BY_TEAM ? null : text, removable: true }); };
    for (const number of knowledge.referring(`#${issue.number}`)) refs(number, issue.number);
    refs(issue.number);
    for (const number of board.duplicatesOf(issue.number)) found.set(number, { why: 'Closed as a duplicate of this', removable: false });
    found.delete(issue.number);
    if (issue.duplicateOf !== null) found.delete(issue.duplicateOf);
    return [...found].sort(([x], [y]) => y - x).flatMap(([number, how]) => { const other = link(number); return other ? [{ ...other, ...how }] : []; });
  };

  const full = (issue: Issue): FullIssue => {
    const files = board.files(issue.number);
    const source = ({ from }: Detail): DetailShown['source'] => {
      if (from === null) return null;
      const file = files.find((f) => f.id === from);
      if (file) return { file: file.name };
      const by = app.interfaces.saidBy(project.id, from);
      const message = app.interfaces.message(project.id, from.split('/')[0]!);
      return by && message ? { said: who(by.id, by.name), at: message.at } : null;
    };
    const chat = issue.interfaceId === null ? undefined : app.interfaces.get(project.id, issue.interfaceId);
    return {
      ...card(issue, files.length), description: issue.description, resolution: issue.resolution,
      details: issue.details.map((d) => ({ label: d.label, value: d.value, team: d.team, at: d.at, by: d.by === null ? null : who(d.by), confirmedBy: d.confirmedBy === null ? null : who(d.confirmedBy), source: source(d) })),
      attachments: files.map(({ id, name, mime, at, summary, summaryBy }) => ({ id, name, mime, at, summary, summaryBy: summaryBy === null ? null : who(summaryBy) })),
      approvedBy: issue.approvedBy === null ? null : who(issue.approvedBy), duplicateOf: issue.duplicateOf === null ? null : link(issue.duplicateOf) ?? null,
      related: related(issue), from: issue.interfaceId === null ? null : { interface: chat?.name ?? 'a removed interface' }, activity: activity(board.log(issue.number), who, who(issue.submitter.id, issue.submitter.name), issue.status === 'resolved' || issue.status === 'closed'),
    };
  };

  return { who, card, cards, full, link };
}
export type Presenter = ReturnType<typeof presenter>;
