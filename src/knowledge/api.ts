import type { Change } from '../shared/change.ts';

// ---- Instructions: what the admin wrote. Paths follow docs/product/instructions/README.md.
import type { TextChange } from './draft.ts';
import type { Clash, Setting } from './texts.ts';

export type Doc = { path: string; content: string; version: number; at: string; by: string };
/** Part of an instruction set. The number is only for the AI to point to, and changes when paragraphs are added. People never see it. */
export type Paragraph = { id: string; path: string; text: string };
export type Rule = { id: string; text: string; path: string };
/** The admin's own words that hold in a place. */
export type Words = { paragraphs: Paragraph[]; rules: Rule[] };

/** Changes to the instructions that are being worked out with the admin. Nothing in it is in effect. */
export type Draft = {
  /** Only what would change, by path. Empty text would remove that document. */
  docs: Record<string, string>;
  /** What was decided without being told, for the admin to check. */
  assumed: string[];
  /** The bot's own: what the admin wants, what is settled and what is still open. */
  notes: string;
  /** Where the admin changed a paragraph by hand that the draft changes too. Their words stay, and the draft's are kept here. */
  clashes: ({ path: string } & Clash)[];
  /** Changes the admin took out, so they aren't proposed again. */
  leftOut: { path: string; was: string[]; now: string[]; /** For the last one: the drafted text before that, and the version of the document it was written over. */ back?: { content: string; over: number } }[];
  at: string;
  /** The message that showed the admin exactly this draft. Null when they haven't seen it as it is now. */
  shownIn: string | null;
  /** The last message that showed it, also when it has changed since. */
  lastShownIn: string | null;
  /** What they were shown last, if the instructions haven't changed since. */
  seen: Pick<Draft, 'docs' | 'assumed' | 'clashes'> | null;
  /** Stands for exactly this draft and what it would replace. */
  stamp: string;
};

// ---- Memory: what the bot keeps for itself. The same format at every level. See docs/architecture/memory.md.

/** Whose memory it is. A playbook is a memory too: its items are the steps for handling one kind of issue. */
export type Place = 'project' | `chat:${string}` | `person:${string}` | `issue:${number}` | `playbook:${string}`;
export type Level = 'project' | 'chat' | 'person' | 'issue' | 'playbook';
export const levelOf = (place: Place) => place.split(':')[0] as Level;

/** What each level may hold. */
export const KINDS = {
  issue: ['conflict', 'ruling', 'tried', 'person', 'ref', 'next', 'cause', 'fix'],
  playbook: ['when', 'ask', 'check', 'cause', 'handler', 'approval', 'avoid'],
  project: ['fact', 'habit', 'rule', 'notice'],
  chat: ['fact', 'habit', 'rule', 'notice', 'person'],
  person: ['fact', 'habit'],
} as const satisfies Record<Level, readonly string[]>;
export type Kind = (typeof KINDS)[Level][number];

/** How much each level may hold, in characters. About 4 make a token. */
export const LIMITS: Record<Level, number> = { project: 3200, chat: 2000, person: 500, issue: 3200, playbook: 6000 };

export type MemoryItem = {
  /** 'i3' within an issue, or 'k12' anywhere else. */
  id: string;
  place: Place;
  kind: Kind;
  /** Names a detail, such as 'payment_ref'. For `ref`, what it points to. For a chat's `person`, their contact ID. */
  key: string | null;
  text: string;
  /** Where it came from: 'm870', 'f12', '#42'. */
  source: string;
  /** Someone said so, but the team hasn't confirmed it. */
  claim: boolean;
  /** Learned from the team. May be acted on anywhere, but not repeated to people outside it. */
  team: boolean;
  /** When a notice stops being true. */
  until: string | null;
  /** `proposed` waits for someone's yes and is not in effect. It ends as `agreed`, with a new item in effect, or as `refused`. */
  state: 'active' | 'proposed' | 'agreed' | 'refused' | 'replaced' | 'closed';
  /** The item that took its place. */
  replacedBy: string | null;
  at: string;
  /** Issues where an action rested on this item, and how many of those were then resolved. */
  used: number;
  worked: number;
};
export type NewItem = { kind: Kind; key?: string | null; text: string; claim?: boolean; team?: boolean; until?: string | null };

export type Playbook = { name: string; when: string; /** The admin wrote one, the bot did, or both. */ by: 'admin' | 'bot' | 'both' };

/** One project's knowledge. */
export interface Knowledge {
  read(path: string): string | undefined;
  docs(): Doc[];
  /** Admin only. Older versions are kept, new rules get their numbers, and a draft of the same text is fitted onto it. */
  write(path: string, content: string, change: Change): Doc;
  versions(path: string): Doc[];
  /** Admin only. Adds every file of a template, keyed by path. */
  load(files: Record<string, string>, change: Change): void;
  export(): Record<string, string>;

  draft(): Draft | undefined;
  /** Adds to the draft, or starts one. A document given as null goes back to how it is now. Nothing takes effect. */
  saveDraft(part: { docs?: Record<string, string | null>; assumed?: string[]; notes?: string }): Draft;
  /** Marks a message as having shown it. False, and nothing is marked, when the draft is no longer the one with that stamp. */
  draftShown(message: string, stamp: string): boolean;
  /**
   * Admin only, and only for exactly what they saw. `stamp` says which draft a page showed them. In a chat, their word must
   * be a message after the one that showed it, or a reaction to that one.
   */
  acceptDraft(change: Change, stamp?: string): string[];
  /** Each change on its own, in the order it is shown. */
  draftChanges(): TextChange[];
  /** Admin only. Takes one change out of the draft. `stamp` says which draft it was picked from. */
  leaveOut(path: string, index: number, change: Change, stamp: string): void;
  /** Admin only. Takes back the last leaving out, as long as nothing has changed since. */
  putBack(change: Change, stamp: string): void;
  /** Admin only. */
  dropDraft(change: Change): void;
  /** What became of each draft, oldest first, and the last message that had shown it. */
  decisions(): { accepted: boolean; changes: number; shownIn: string | null }[];

  /** The project's words and those of the given interfaces, by their short names. Without any, every interface's. */
  words(slugs?: string[]): Words;
  /** Every paragraph and rule there ever was, for finding where quoted words stood. `still` means they are there now. */
  everWritten(): { path: string; text: string; still: boolean }[];
  /** A value code obeys, the interface's own first. Undefined when it is off or was never set. */
  setting(name: Setting, slug?: string): string | undefined;

  /** What is in effect now. Notices that have ended are left out. */
  items(place: Place): MemoryItem[];
  item(id: string): MemoryItem | undefined;
  /**
   * Adds and closes single items in one step; a memory is never rewritten as a whole. An item with the same kind and key
   * replaces the older one.
   * Refused when the memory would be too full, when it is locked, or when the source can't teach this.
   * The newest word wins: something that was dropped or changed can't come back from a message older than that.
   * `observed` means the source is a finished issue the bot looked back on, not something a person said.
   */
  remember(place: Place, items: { add?: NewItem[]; close?: string[] }, change: Change, how?: { proposed?: boolean; observed?: boolean; /** With `proposed`: items to close once it is agreed. */ replaces?: string[] }): { added: MemoryItem[]; closed: MemoryItem[] };
  /** Several changes that are saved together, or not at all when one is refused. */
  whole<T>(work: () => T): T;
  /** Proposed items waiting for a yes. `close` can also withdraw one. */
  waiting(): MemoryItem[];
  /** The caller checks who may confirm. */
  confirm(id: string, yes: boolean, change: Change): MemoryItem;
  /** Puts back what an item replaced or closed. Team only. */
  restore(id: string, change: Change): MemoryItem;
  /** What the team had dropped from a place, newest first, so it isn't learned again from an old message. */
  dropped(place: Place): MemoryItem[];
  /** What an item replaced, newest first. */
  history(id: string): MemoryItem[];

  playbooks(): Playbook[];
  /** Admin only. The bot can't change a locked memory. */
  lock(place: Place, locked: boolean, change: Change): void;
  locked(place: Place): boolean;

  /** Records that an action on an issue rested on an item, so we can see whether it works. */
  use(itemId: string, issue: number): void;
  /** Notes whether the issue ended well, for every item that was used on it. */
  outcome(issue: number, worked: boolean): void;
  /** Moves what a chat knew about someone into their own memory, once they are registered. */
  adopt(person: string, contacts: string[]): void;
  /** Ends old notices and forgets people outside the project who haven't been seen for a while. No AI. */
  tidy(notSeenSince: string): number;

  /** Issues whose memory points to this reference, such as '#31' or 'k7'. */
  referring(ref: string): number[];
  /** Issues whose memory matches any of the words, best first. Includes resolved ones. */
  searchIssues(text: string, limit?: number): number[];
  /** Items outside issues that match any of the words. */
  searchItems(text: string, limit?: number): MemoryItem[];
}
