import type { Message as AiMessage } from '@earendil-works/pi-ai';
import type { Db, ModuleSchema } from '../shared/db.ts';
import type { Links } from './tools.ts';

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
    CREATE TABLE looked_over (project TEXT NOT NULL, issue INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (project, issue));
  `],
};

/** One chat's continuing conversation with the AI. `handled` is the last message it has dealt with. */
export type Session = { summary: string; transcript: AiMessage[]; handled: string | null; updatedAt: string };

/** What the AI saw, did and thought in one run. The inspector answers from this. */
export type Run = {
  id: number; project: string; interfaceId: string; startedAt: string; endedAt: string; model: string | null;
  saw: string; steps: { tool: string; args: unknown; result: string; refused: boolean }[]; note: string; error: string | null;
  tokensIn: number; tokensOut: number; cost: number;
};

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
    addRun(run: Omit<Run, 'id'>): number {
      return Number(db.prepare(`INSERT INTO runs (project, interfaceId, startedAt, endedAt, model, saw, steps, note, error, tokensIn, tokensOut, cost)
        VALUES (@project, @interfaceId, @startedAt, @endedAt, @model, @saw, @steps, @note, @error, @tokensIn, @tokensOut, @cost)`).run({ ...run, steps: JSON.stringify(run.steps) }).lastInsertRowid);
    },
    runs: (project: string, interfaceId?: string, limit = 50): Run[] => (interfaceId === undefined
      ? db.prepare('SELECT * FROM runs WHERE project = ? ORDER BY id DESC LIMIT ?').all(project, limit)
      : db.prepare('SELECT * FROM runs WHERE project = ? AND interfaceId = ? ORDER BY id DESC LIMIT ?').all(project, interfaceId, limit)).map((row: any) => ({ ...row, steps: JSON.parse(row.steps) })),
    lookedOver: (project: string, issue: number) => (db.prepare('SELECT at FROM looked_over WHERE project = ? AND issue = ?').get(project, issue) as { at: string } | undefined)?.at,
    markLookedOver: (project: string, issue: number, at: string) => { db.prepare('INSERT INTO looked_over VALUES (?, ?, ?) ON CONFLICT (project, issue) DO UPDATE SET at = excluded.at').run(project, issue, at); },
  };
}
export type Store = ReturnType<typeof openStore>;
