import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';

export type Db = Database.Database;

/** The tables one module owns. Steps run once, in order. To change a table later, add a step. */
export type ModuleSchema = { module: string; steps: string[] };

/** Opens the database and brings each module's tables up to date. Use ':memory:' in tests. */
export function openDb(path: string, schemas: ModuleSchema[]): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.exec('CREATE TABLE IF NOT EXISTS module_versions (module TEXT PRIMARY KEY, version INTEGER NOT NULL)');
  const upgrade = db.transaction(() => {
    for (const { module, steps } of schemas) {
      const row = db.prepare('SELECT version FROM module_versions WHERE module = ?').get(module) as { version: number } | undefined;
      for (const step of steps.slice(row?.version ?? 0)) db.exec(step);
      db.prepare('INSERT INTO module_versions VALUES (?, ?) ON CONFLICT (module) DO UPDATE SET version = excluded.version').run(module, steps.length);
    }
  });
  upgrade.immediate();
  return db;
}
