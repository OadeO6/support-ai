// The agreement between the issue board and everything that uses it: agent tools, dashboard, chat.
// Changing this file affects other modules, so agree it first.
import type { Change } from '../shared/change.ts';

export type Status = 'new' | 'in_progress' | 'resolved' | 'closed';
export type CloseReason = 'duplicate' | 'withdrawn' | 'not_an_issue' | 'no_reply';
export type Approval = 'none' | 'needed' | 'approved';

/** `id` is the chat contact, such as 'c17', so two people with the same name stay apart. Null if typed in by hand. */
export type Submitter = { id: string | null; name: string };

/** A paragraph of the description, or one line of a checklist in it. `by` is who wrote it, null for the bot. */
export type Written = { text: string; by: string | null };

/** A fact about this issue. No label is decided beforehand: they come from what people say. */
export type Detail = {
  label: string;
  value: string;
  /** The message, reaction or file it came from, such as 'm870', 'm870/c17' or 'f12'. Null when someone typed it on the board. */
  from: string | null;
  /** Who put it here, null for the bot. The bot doesn't overwrite a person's. */
  by: string | null;
  /** People outside the team must not hear it. */
  team: boolean;
  /** The team member who said it is right. */
  confirmedBy: string | null;
  at: string;
};
/** For one that is there already, what is left out stays as it is. `was` is its name until now, when it gets another. */
export type NewDetail = { label: string; value?: string; from?: string | null; team?: boolean; was?: string };

/** Something the issue can't go on without. A 'detail' is a missing one, and ends when a detail with that label is given. */
export type Wait = {
  kind: 'detail' | 'approval' | 'other';
  what: string;
  /** Who must provide it: a person or contact by ID, or words such as "the bank". Null is whoever reported the issue. */
  who: string | null;
  since: string;
  /** How often a message asked for exactly this since, and when last. Counted from the log. */
  asked: number;
  lastAsked: string | null;
};
export type NewWait = Pick<Wait, 'kind' | 'what'> & { who?: string | null };

export type Issue = {
  number: number;
  title: string;
  /** What the problem is, in plain words, as it is understood now. */
  description: Written[];
  /** The project's own words for kinds of issue. None, one or several. */
  labels: string[];
  submitter: Submitter;
  details: Detail[];
  waiting: Wait[];
  status: Status;
  closeReason: CloseReason | null;
  duplicateOf: number | null;
  assignee: string | null;
  helpers: string[];
  /** 'needed' while it waits for an approval. */
  approval: Approval;
  approvedBy: string | null;
  urgent: boolean;
  resolution: string | null;
  /** The interface and message it came from. */
  interfaceId: string | null;
  source: string | null;
  /** Goes up by one with every change. */
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type NewIssue = {
  title: string;
  description?: string;
  labels?: string[];
  submitter: Submitter;
  details?: NewDetail[];
  waiting?: NewWait[];
  urgent?: boolean;
  approval?: 'none' | 'needed';
  interfaceId?: string;
  /** A second problem of the same kind in the same message. */
  separate?: boolean;
};

export type IssuePatch = Partial<Pick<Issue, 'title' | 'labels' | 'submitter' | 'status' | 'closeReason' | 'duplicateOf' | 'assignee' | 'helpers' | 'approval' | 'urgent' | 'resolution'>> & {
  /** The whole text as it should read. Paragraphs that stay keep their writer. */
  description?: string;
  /** Ticks lines of a checklist in it, named by their words, and leaves everything else as it is. */
  ticks?: { line: string; done: boolean }[];
  details?: { set?: NewDetail[]; remove?: string[]; confirm?: string[] };
  /**
   * `end` names what is no longer awaited, and `approved` an approval that was given, both in the words of the wait. When the same
   * words are awaited from two people, add who: "Approval, from p4".
   */
  waiting?: { add?: NewWait[]; end?: string[]; approved?: string[] };
};

export type LogEntry = {
  id: number;
  /** Entries saved by the same change share this number. */
  batch: number;
  issue: number;
  at: string;
  change: Change;
  /** 'opened', 'changed', 'note', 'file', 'memory', 'said', 'link', 'undo' */
  action: string;
  /** The field, or one part of it: 'detail:Payment reference', 'waiting:Payment reference'. */
  field: string | null;
  before: unknown;
  after: unknown;
};

export type Note = { id: number; issue: number; by: string; text: string; at: string };
/** `summary` is one line saying what is in it, by the person in `summaryBy` or, when null, the bot. */
export type IssueFile = { id: string; issue: number; name: string; mime: string; at: string; summary: string | null; summaryBy: string | null };

export type IssueFilter = {
  status?: Status[];
  assignee?: string | null;
  submitterId?: string;
  /** However it is written: 'Camp IDs' also finds 'camp_id'. */
  label?: string;
  approval?: Approval;
  text?: string;
};

export type BoardEvent =
  | { type: 'issue.created' | 'issue.resolved' | 'issue.closed' | 'issue.reopened'; issue: Issue; change: Change }
  | { type: 'issue.changed'; issue: Issue; before: Issue; fields: string[]; change: Change }
  | { type: 'file.added'; issue: Issue; change: Change }
  | { type: 'note.added'; issue: Issue; note: Note; change: Change };

/**
 * One project's board. Every change is checked, saved together with its log entry, then announced.
 * Throws `Refused` when a rule is broken.
 */
export interface Board {
  readonly project: string;

  /** The same message, submitter and first label (or title) returns the existing issue instead of opening another, unless it is `separate`. */
  create(issue: NewIssue, change: Change): Issue;
  /** The issue that `create` would return instead of opening another. */
  already(issue: NewIssue, change: Change): Issue | undefined;
  get(number: number): Issue | undefined;
  /** Newest first. */
  list(filter?: IssueFilter): Issue[];

  /**
   * Rules: assigning, resolving, closing, and clearing or approving the approval tag need the word of a team
   * member. Anyone's word can reopen. Closing needs a reason, and a duplicate needs `duplicateOf`.
   * An open issue is in_progress when it has an assignee and new when it doesn't.
   * The bot can't change or remove what a person wrote in the description, or overwrite a detail they set or confirmed, unless the team says so.
   * A missing detail is no longer awaited once it is given. Anything else ends when the team says so.
   * Closing a duplicate gives its details and files to the original, which keeps its own where both have one.
   * Labels that differ only in spelling are written the way the project already does.
   * `expectedVersion` refuses if the issue has changed since.
   */
  update(number: number, patch: IssuePatch, change: Change, expectedVersion?: number): Issue;

  /** Team only. */
  addNote(number: number, text: string, change: Change): Note;
  notes(number: number): Note[];
  addFile(number: number, file: { id: string; name: string; mime: string }, change: Change): void;
  /** One line on what is in a file. The bot's gives way to a person's. */
  describeFile(number: number, file: string, summary: string, change: Change): void;
  files(number: number): IssueFile[];
  /** Whether a file is on any issue. */
  hasFile(id: string): boolean;
  /** How many files each issue has, for lists. */
  fileCounts(): Map<number, number>;
  duplicatesOf(number: number): number[];

  /** The labels in use, most used first, so they are used again. */
  labels(): { label: string; issues: number }[];
  /** The same for the labels of details. */
  detailLabels(): { label: string; issues: number }[];

  log(number: number): LogEntry[];
  /** For other modules to record what they did to an issue, such as memory items or messages sent. */
  record(number: number, entry: { action: string; field?: string; before?: unknown; after?: unknown }, change: Change): void;
  /** Team only. Reverses the change an entry belongs to, meaning everything that was saved together, and logs it. Refuses if any of it has changed since. */
  undo(logId: number, change: Change): Issue;

  /** Called after the change is saved. Returns a function that stops listening. */
  on(listener: (event: BoardEvent) => void): () => void;
}

// src/board/index.ts exports:
//   boardSchema: ModuleSchema
//   openBoard(db: Db, project: string, people: People): Board
