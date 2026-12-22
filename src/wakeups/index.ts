import { Refused } from '../shared/change.ts';
import type { Db, ModuleSchema } from '../shared/db.ts';
import type { Clock } from '../shared/time.ts';

/** What makes a wake-up pointless. Checked by code when it is due, so a settled matter costs no AI call. */
export const SETTLED = ['assigned', 'details_given', 'finished', 'never'] as const;
export type Settled = (typeof SETTLED)[number];

export type WakeUp = {
  id: string;
  project: string;
  interfaceId: string;
  issue: number | null;
  /** ISO time. */
  due: string;
  /** What to look at when it is due, in plain words. */
  reason: string;
  skipIf: Settled;
  /** Repeats after this many milliseconds. Null for once. */
  every: number | null;
  state: 'pending' | 'done' | 'skipped' | 'cancelled';
};

export const wakeupsSchema: ModuleSchema = {
  module: 'wakeups',
  steps: [`
    CREATE TABLE wakeups (
      id INTEGER PRIMARY KEY, project TEXT NOT NULL, interfaceId TEXT NOT NULL, issue INTEGER, due TEXT NOT NULL, reason TEXT NOT NULL,
      skipIf TEXT NOT NULL, every INTEGER, state TEXT NOT NULL, createdAt TEXT NOT NULL
    );
    CREATE INDEX wakeups_due ON wakeups (state, due);
  `],
};

export interface WakeUps {
  set(input: Omit<WakeUp, 'id' | 'state' | 'every' | 'due'> & { due: Date; every?: number | null }): WakeUp;
  cancel(project: string, id: string): void;
  pending(project: string, interfaceId?: string): WakeUp[];
  /** Everything due now, across projects. */
  due(): WakeUp[];
  /** Marks one as handled. A repeating one is set for its next time, skipping any that were missed. */
  finish(id: string, state: 'done' | 'skipped'): void;
}

const MAX_PENDING = 50;
const SHORTEST_REPEAT = 60_000;

export function openWakeUps(db: Db, clock: Clock): WakeUps {
  const number = (id: string) => (/^w[1-9]\d*$/.test(id) ? Number(id.slice(1)) : -1);
  const from = (row: any): WakeUp => { const { createdAt: _, ...rest } = row; return { ...rest, id: `w${row.id}` }; };
  return {
    set(input) {
      if (!input.reason.trim()) throw new Refused('Say what to check when waking up.');
      if (Number.isNaN(input.due.getTime())) throw new Refused("That time couldn't be understood.");
      if (input.every && input.every < SHORTEST_REPEAT) throw new Refused('A repeating wake-up needs at least a minute between runs.');
      return db.transaction(() => {
        const { n } = db.prepare("SELECT COUNT(*) AS n FROM wakeups WHERE project = ? AND interfaceId = ? AND state = 'pending'").get(input.project, input.interfaceId) as { n: number };
        if (n >= MAX_PENDING) throw new Refused('This chat already has too many wake-ups waiting. Cancel some first.');
        const { lastInsertRowid } = db.prepare("INSERT INTO wakeups (project, interfaceId, issue, due, reason, skipIf, every, state, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)")
          .run(input.project, input.interfaceId, input.issue, input.due.toISOString(), input.reason.trim(), input.skipIf, input.every ?? null, clock.now().toISOString());
        return from(db.prepare('SELECT * FROM wakeups WHERE id = ?').get(lastInsertRowid));
      }).immediate();
    },
    cancel(project, id) {
      const { changes } = db.prepare("UPDATE wakeups SET state = 'cancelled' WHERE project = ? AND id = ? AND state = 'pending'").run(project, number(id));
      if (changes === 0) throw new Refused(`There is no wake-up ${id} waiting.`);
    },
    pending: (project, interfaceId) => (interfaceId === undefined
      ? db.prepare("SELECT * FROM wakeups WHERE project = ? AND state = 'pending' ORDER BY due").all(project)
      : db.prepare("SELECT * FROM wakeups WHERE project = ? AND interfaceId = ? AND state = 'pending' ORDER BY due").all(project, interfaceId)).map(from),
    due: () => db.prepare("SELECT * FROM wakeups WHERE state = 'pending' AND due <= ? ORDER BY due").all(clock.now().toISOString()).map(from),
    finish(id, state) {
      const row = db.prepare("SELECT * FROM wakeups WHERE id = ? AND state = 'pending'").get(number(id)) as any;
      if (!row) return;
      if (!row.every) { db.prepare('UPDATE wakeups SET state = ? WHERE id = ?').run(state, row.id); return; }
      const now = clock.now().getTime();
      const missed = Math.max(0, Math.floor((now - Date.parse(row.due)) / row.every));
      db.prepare('UPDATE wakeups SET due = ? WHERE id = ?').run(new Date(Date.parse(row.due) + (missed + 1) * row.every).toISOString(), row.id);
    },
  };
}
