import type { Change } from '../shared/change.ts';

// ---- Instruction set: what people wrote. Paths follow docs/product/instructions/README.md.

export type Doc = { path: string; content: string; version: number; at: string; by: string };
export type Rule = { id: string; name: string; path: string };

/** Instructions being worked out with the admin. One for each project, and never in effect until they accept it. */
export type Draft = {
  /** Only what would change, by path. Empty text would remove that document. */
  docs: Record<string, string>;
  /** What the bot decided without being told. */
  assumed: string[];
  /** The bot's own notes on what the admin wants and what is still open, so it can carry on another day. */
  notes: string;
  at: string;
  /** The message that showed the admin exactly this. Null if the draft, or what it would replace, has changed since. */
  shownIn: string | null;
  /** What they were last shown, if what it would replace is still the same. Null if they have seen nothing yet. */
  seen: { docs: Record<string, string>; assumed: string[] } | null;
};

// ---- Memory: what the bot keeps for itself. The same format at every level. See docs/architecture/memory.md.

/** Whose memory it is. A playbook is a memory too: its items are the steps for handling one kind of issue. */
export type Place = 'project' | `chat:${string}` | `person:${string}` | `issue:${number}` | `playbook:${string}`;
export type Level = 'project' | 'chat' | 'person' | 'issue' | 'playbook';
export const levelOf = (place: Place) => place.split(':')[0] as Level;

/** What each level may hold. */
export const KINDS = {
  issue: ['need', 'have', 'conflict', 'ruling', 'tried', 'person', 'ref', 'next', 'cause', 'fix'],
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
  /** `proposed` waits for someone's yes and is not in effect. */
  state: 'active' | 'proposed' | 'replaced' | 'closed';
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
  /** Admin only. Older versions are kept. */
  write(path: string, content: string, change: Change): Doc;
  versions(path: string): Doc[];
  /** Admin only. Adds every file of a template, keyed by path. */
  load(files: Record<string, string>, change: Change): void;
  export(): Record<string, string>;

  draft(): Draft | undefined;
  /** Adds to the draft, or starts one. A document given as null goes back to how it is now. Nothing takes effect. */
  saveDraft(part: { docs?: Record<string, string | null>; assumed?: string[]; notes?: string }): Draft;
  draftShown(message: string): void;
  /** Admin only. When the word comes from a message, it must be later than the one that showed exactly this draft. */
  acceptDraft(change: Change): string[];
  /** Admin only. */
  dropDraft(change: Change): void;

  /** Rules and guardrails that apply in one chat. */
  rules(chat?: string): Rule[];
  /** A value from the timings, the chat's own first. */
  timing(name: string, chat?: string): string | undefined;

  /** What is in effect now. Notices that have ended are left out. */
  items(place: Place): MemoryItem[];
  item(id: string): MemoryItem | undefined;
  /**
   * Adds and closes single items in one step; a memory is never rewritten as a whole. An item with the same kind and key
   * replaces the older one, and in an issue `have` closes the matching `need`.
   * Refused when the memory would be too full, when it is locked, or when the source can't teach this.
   * The newest word wins: something that was dropped or changed can't come back from a message older than that.
   * `observed` means the source is a finished issue the bot looked back on, not something a person said.
   */
  remember(place: Place, items: { add?: NewItem[]; close?: string[] }, change: Change, how?: { proposed?: boolean; observed?: boolean; /** With `proposed`: items to close once it is agreed. */ replaces?: string[] }): { added: MemoryItem[]; closed: MemoryItem[] };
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
