import type { Message as AiMessage } from '@earendil-works/pi-ai';
import type { Db, ModuleSchema } from '../shared/db.ts';
import type { Links } from './tools/index.ts';

export const agentSchema: ModuleSchema = {
  module: 'agent',
  steps: [`
    CREATE TABLE chat_sessions (
      project TEXT NOT NULL, interfaceId TEXT NOT NULL, summary TEXT NOT NULL, transcript TEXT NOT NULL, handled TEXT, updatedAt TEXT NOT NULL,
      PRIMARY KEY (project, interfaceId)
    );
    CREATE TABLE message_issues (project TEXT NOT NULL, message TEXT NOT NULL, issue INTEGER NOT NULL, PRIMARY KEY (project, message, issue));
    CREATE TABLE runs (
      id INTEGER PRIMARY KEY, project TEXT NOT NULL, interfaceId TEXT NOT NULL, startedAt TEXT NOT NULL, endedAt TEXT NOT NULL, model TEXT,
      saw TEXT NOT NULL, steps TEXT NOT NULL, note TEXT NOT NULL, error TEXT, tokensIn INTEGER NOT NULL, tokensOut INTEGER NOT NULL, cost REAL NOT NULL
    );
    CREATE INDEX runs_chat ON runs (project, interfaceId, id);
    CREATE TABLE message_learned (project TEXT NOT NULL, message TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY (project, message, item));
    CREATE TABLE look_backs (project TEXT NOT NULL, subject TEXT NOT NULL, due TEXT, doneAt TEXT, PRIMARY KEY (project, subject));
    CREATE TABLE looked_over (project TEXT NOT NULL, issue INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (project, issue));
  `, `
    CREATE TABLE messages_later (id INTEGER PRIMARY KEY, project TEXT NOT NULL, interfaceId TEXT NOT NULL, text TEXT NOT NULL, items TEXT NOT NULL, due TEXT NOT NULL);
  `],
};

/** One chat's continuing conversation with the AI. `handled` is the last message it has dealt with. */
export type Session = { summary: string; transcript: AiMessage[]; handled: string | null; updatedAt: string };

/** The admin's words an action rested on, as they were then. */
export type Resting = { id: string; path: string; text: string };

/** What a step made, for showing it later without reading it out of the answer: items it learned, or the issue it opened. */
export type Made = { learned?: string[]; issue?: number };

/** What the AI saw, did and thought in one run. When it is asked why, it answers from this. */
export type Run = {
  /** `interfaceId` is 'look-back' when it was looking back instead of taking part in a chat. */
  id: number; project: string; interfaceId: string; startedAt: string; endedAt: string; model: string | null;
  saw: string; steps: { tool: string; args: unknown; result: string; refused: boolean; words?: Resting[]; made?: Made }[]; note: string; error: string | null;
  tokensIn: number; tokensOut: number; cost: number;
};

export type Later = { id: number; project: string; interfaceId: string; text: string; items: string[]; due: string };

export function openStore(db: Db) {
  return {
    session(project: string, interfaceId: string): Session {
      const row = db.prepare('SELECT * FROM chat_sessions WHERE project = ? AND interfaceId = ?').get(project, interfaceId) as any;
      return row ? { summary: row.summary, transcript: JSON.parse(row.transcript), handled: row.handled, updatedAt: row.updatedAt } : { summary: '', transcript: [], handled: null, updatedAt: '' };
    },
    saveSession(project: string, interfaceId: string, s: Session) {
      db.prepare(`INSERT INTO chat_sessions VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (project, interfaceId) DO UPDATE SET
        summary = excluded.summary, transcript = excluded.transcript, handled = excluded.handled, updatedAt = excluded.updatedAt`)
        .run(project, interfaceId, s.summary, JSON.stringify(s.transcript), s.handled, s.updatedAt);
    },
    links: (project: string): Links => ({
      add: (message, issue) => { db.prepare('INSERT OR IGNORE INTO message_issues VALUES (?, ?, ?)').run(project, message, issue); },
      of: (message) => (db.prepare('SELECT issue FROM message_issues WHERE project = ? AND message = ? ORDER BY issue').all(project, message) as { issue: number }[]).map((r) => r.issue),
    }),
    messagesOf: (project: string, issue: number) => (db.prepare('SELECT message FROM message_issues WHERE project = ? AND issue = ?').all(project, issue) as { message: string }[]).map((r) => r.message),
    learned: {
      add: (project: string, message: string, item: string) => { db.prepare('INSERT OR IGNORE INTO message_learned VALUES (?, ?, ?)').run(project, message, item); },
      messages: (project: string, item: string) => (db.prepare('SELECT message FROM message_learned WHERE project = ? AND item = ?').all(project, item) as { message: string }[]).map((r) => r.message),
      in: (project: string, message: string) => (db.prepare('SELECT item FROM message_learned WHERE project = ? AND message = ?').all(project, message) as { item: string }[]).map((r) => r.item),
    },
    /** What waits until quiet hours are over. `items` are what it tells people about, or asks a yes for. */
    later: {
      add: (m: Omit<Later, 'id'>) => { db.prepare('INSERT INTO messages_later (project, interfaceId, text, items, due) VALUES (?, ?, ?, ?, ?)').run(m.project, m.interfaceId, m.text, JSON.stringify(m.items), m.due); },
      due: (now: Date): Later[] => (db.prepare('SELECT * FROM messages_later WHERE due <= ? ORDER BY id').all(now.toISOString()) as any[]).map((row) => ({ ...row, items: JSON.parse(row.items) })),
      again: (id: number, due: Date) => { db.prepare('UPDATE messages_later SET due = ? WHERE id = ?').run(due.toISOString(), id); },
      done: (id: number) => { db.prepare('DELETE FROM messages_later WHERE id = ?').run(id); },
    },
    /** Looking back over finished work: 'issue:42', or 'night'. Kept here so a restart doesn't lose one. */
    lookBack: {
      plan: (project: string, subject: string, due: Date) => { db.prepare('INSERT INTO look_backs (project, subject, due) VALUES (?, ?, ?) ON CONFLICT (project, subject) DO UPDATE SET due = excluded.due').run(project, subject, due.toISOString()); },
      due: (now: Date) => db.prepare('SELECT project, subject FROM look_backs WHERE due IS NOT NULL AND due <= ? ORDER BY due').all(now.toISOString()) as { project: string; subject: string }[],
      done: (project: string, subject: string, at: Date) => { db.prepare('UPDATE look_backs SET due = NULL, doneAt = ? WHERE project = ? AND subject = ?').run(at.toISOString(), project, subject); },
      lastDone: (project: string, subject: string) => (db.prepare('SELECT doneAt FROM look_backs WHERE project = ? AND subject = ?').get(project, subject) as { doneAt: string | null } | undefined)?.doneAt ?? null,
    },
    addRun(run: Omit<Run, 'id'>): number {
      return Number(db.prepare(`INSERT INTO runs (project, interfaceId, startedAt, endedAt, model, saw, steps, note, error, tokensIn, tokensOut, cost)
        VALUES (@project, @interfaceId, @startedAt, @endedAt, @model, @saw, @steps, @note, @error, @tokensIn, @tokensOut, @cost)`).run({ ...run, steps: JSON.stringify(run.steps) }).lastInsertRowid);
    },
    runsSince: (project: string, at: string): Run[] => (db.prepare('SELECT * FROM runs WHERE project = ? AND endedAt > ? ORDER BY id').all(project, at) as any[]).map((row) => ({ ...row, steps: JSON.parse(row.steps) })),
    runs: (project: string, interfaceId?: string, limit = 50): Run[] => (interfaceId === undefined
      ? db.prepare('SELECT * FROM runs WHERE project = ? ORDER BY id DESC LIMIT ?').all(project, limit)
      : db.prepare('SELECT * FROM runs WHERE project = ? AND interfaceId = ? ORDER BY id DESC LIMIT ?').all(project, interfaceId, limit)).map((row: any) => ({ ...row, steps: JSON.parse(row.steps) })),
    /** Those that ran in a chat at any time between the two, oldest first. */
    runsBetween: (project: string, interfaceId: string, from: string, to: string): Run[] => (db.prepare('SELECT * FROM runs WHERE project = ? AND interfaceId = ? AND endedAt >= ? AND startedAt <= ? ORDER BY id').all(project, interfaceId, from, to) as any[]).map((row) => ({ ...row, steps: JSON.parse(row.steps) })),
    lookedOver: (project: string, issue: number) => (db.prepare('SELECT at FROM looked_over WHERE project = ? AND issue = ?').get(project, issue) as { at: string } | undefined)?.at,
    markLookedOver: (project: string, issue: number, at: string) => { db.prepare('INSERT INTO looked_over VALUES (?, ?, ?) ON CONFLICT (project, issue) DO UPDATE SET at = excluded.at').run(project, issue, at); },
  };
}
export type Store = ReturnType<typeof openStore>;
