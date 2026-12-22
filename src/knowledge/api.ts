import type { Change } from '../shared/change.ts';

// ---- Instruction set: what people wrote. Paths follow docs/product/instructions/README.md.

export type Doc = { path: string; content: string; version: number; at: string; by: string };
export type Rule = { id: string; name: string; path: string };
export type Playbook = { name: string; description: string; path: string };

// ---- Lessons: what the bot learned

export type Lesson = {
  id: string;
  when: string;
  do: string;
  /** Only for one chat, by its slug. Null for the whole project. */
  chat: string | null;
  source: string;
  state: 'active' | 'archived';
  at: string;
};

// ---- Issue memory: what the AI needs to know about one issue. Not shown to people.

export const MEMORY_KINDS = ['need', 'have', 'conflict', 'ruling', 'tried', 'person', 'ref', 'next', 'cause', 'fix'] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];
export type MemoryItem = {
  id: string;
  kind: MemoryKind;
  /** Names a detail for `need` and `have`, such as 'payment_ref'. For `ref`, what it points to, such as '#31' or 'L7'. */
  key: string | null;
  text: string;
  /** Where it came from: 'm870', 'f12'. */
  source: string;
  /** Someone said so, but the team hasn't confirmed it. */
  claim: boolean;
  /** Learned from the team. May be acted on anywhere, but not repeated to submitters. */
  team: boolean;
  at: string;
};
export type NewMemoryItem = { kind: MemoryKind; key?: string | null; text: string; claim?: boolean; team?: boolean };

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

  /** Rules and guardrails that apply in one chat. */
  rules(chat?: string): Rule[];
  playbooks(): Playbook[];
  /** A value from the timings, the chat's own first. */
  timing(name: string, chat?: string): string | undefined;

  /** Active lessons for a chat: the project's and its own. */
  lessons(chat?: string): Lesson[];
  lesson(id: string): Lesson | undefined;
  /** Only on a team member's word. Replacing one archives it. */
  learn(lesson: { when: string; do: string; chat?: string | null; replaces?: string }, change: Change): Lesson;
  /** Only on a team member's word. */
  forget(id: string, change: Change): void;

  memory(issue: number): MemoryItem[];
  /**
   * Adds and closes single items; the whole memory is never rewritten. A `have` closes the `need` with the same key,
   * and a newer `need`, `have` or `ref` replaces the older one with the same key.
   */
  remember(issue: number, items: { add?: NewMemoryItem[]; close?: string[] }, change: Change): { added: MemoryItem[]; closed: MemoryItem[] };
  /** Issues whose memory points to this reference, such as '#31' or 'L7'. */
  referring(ref: string): number[];
  /** Issues whose memory matches any of the words, best first. Includes resolved ones. */
  searchMemory(text: string, limit?: number): number[];
}
