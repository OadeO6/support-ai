// The agreement between the issue board and everything that uses it: agent tools, dashboard, chat.
// Changing this file affects other modules, so agree it first.
import type { Change } from '../shared/change.ts';

export type Status = 'new' | 'in_progress' | 'resolved' | 'closed';
export type CloseReason = 'duplicate' | 'withdrawn' | 'not_an_issue' | 'no_reply';
export type Approval = 'none' | 'needed' | 'approved';

/** `id` is the chat contact, such as 'c17', so two people with the same name stay apart. Null if typed in by hand. */
export type Submitter = { id: string | null; name: string };

export type Issue = {
  number: number;
  title: string;
  /** Free text such as 'missing_camp_id'. The project decides its own types. */
  type: string;
  submitter: Submitter;
  affected: { name: string; sorted: boolean }[];
  status: Status;
  closeReason: CloseReason | null;
  duplicateOf: number | null;
  assignee: string | null;
  helpers: string[];
  approval: Approval;
  /** What the issue can't continue without, in plain words. Null when nothing is missing. */
  waitingFor: string | null;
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
  type: string;
  submitter: Submitter;
  affected?: { name: string; sorted: boolean }[];
  urgent?: boolean;
  approval?: 'none' | 'needed';
  waitingFor?: string | null;
  interfaceId?: string;
};

export type IssuePatch = Partial<Pick<Issue,
  'title' | 'type' | 'submitter' | 'affected' | 'status' | 'closeReason' | 'duplicateOf' |
  'assignee' | 'helpers' | 'approval' | 'waitingFor' | 'urgent' | 'resolution'>>;

export type LogEntry = {
  id: number;
  /** Entries saved by the same change share this number. */
  batch: number;
  issue: number;
  at: string;
  change: Change;
  /** 'opened', 'changed', 'note', 'file', 'memory', 'said', 'link', 'undo' */
  action: string;
  field: string | null;
  before: unknown;
  after: unknown;
};

export type Note = { id: number; issue: number; by: string; text: string; at: string };
export type IssueFile = { id: string; issue: number; name: string; mime: string; at: string };

export type IssueFilter = {
  status?: Status[];
  assignee?: string | null;
  submitterId?: string;
  type?: string;
  approval?: Approval;
  text?: string;
};

export type BoardEvent =
  | { type: 'issue.created' | 'issue.resolved' | 'issue.closed' | 'issue.reopened'; issue: Issue; change: Change }
  | { type: 'issue.changed'; issue: Issue; fields: string[]; change: Change }
  | { type: 'note.added'; issue: Issue; note: Note; change: Change };

/**
 * One project's board. Every change is checked, saved together with its log entry, then announced.
 * Throws `Refused` when a rule is broken.
 */
export interface Board {
  readonly project: string;

  /** The same message, type and submitter returns the existing issue instead of opening another. */
  create(issue: NewIssue, change: Change): Issue;
  get(number: number): Issue | undefined;
  /** Newest first. */
  list(filter?: IssueFilter): Issue[];

  /**
   * Rules: assigning, resolving, closing, and clearing or approving the approval tag need the word of a team
   * member. Anyone's word can reopen. Closing needs a reason, and a duplicate needs `duplicateOf`.
   * An open issue is in_progress when it has an assignee and new when it doesn't.
   * `expectedVersion` refuses if the issue has changed since.
   */
  update(number: number, patch: IssuePatch, change: Change, expectedVersion?: number): Issue;

  /** Team only. */
  addNote(number: number, text: string, change: Change): Note;
  notes(number: number): Note[];
  addFile(number: number, file: { id: string; name: string; mime: string }, change: Change): void;
  files(number: number): IssueFile[];

  log(number: number): LogEntry[];
  /** For other modules to record what they did to an issue, such as memory items or messages sent. */
  record(number: number, entry: { action: string; field?: string; before?: unknown; after?: unknown }, change: Change): void;
  /** Team only. Reverses the whole change an entry belongs to, and logs it. Refuses if any of it has changed since. */
  undo(logId: number, change: Change): Issue;

  /** Called after the change is saved. Returns a function that stops listening. */
  on(listener: (event: BoardEvent) => void): () => void;
}

// src/board/index.ts exports:
//   boardSchema: ModuleSchema
//   openBoard(db: Db, project: string, people: People): Board
