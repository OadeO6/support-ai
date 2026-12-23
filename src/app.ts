import type { Models } from '@earendil-works/pi-ai';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openAccounts } from './accounts/index.ts';
import { createEngine, type EngineOptions } from './agent/engine.ts';
import { agentSchema, openStore } from './agent/store.ts';
import { boardSchema, openBoard, type Board } from './board/index.ts';
import { interfacesSchema, openInterfaces, type Interfaces } from './interfaces/index.ts';
import { openLine } from './interfaces/own-lines.ts';
import { knowledgeSchema, openKnowledge, type Knowledge } from './knowledge/index.ts';
import { openMedia } from './media/index.ts';
import { openProjects, openUsers, projectsSchema } from './projects/index.ts';
import { Refused } from './shared/change.ts';
import { openDb } from './shared/db.ts';
import { diskStore, memoryStore } from './shared/files.ts';
import { realClock, type Clock } from './shared/time.ts';
import { loadSkills } from './skills/index.ts';
import { openWakeUps, wakeupsSchema } from './wakeups/index.ts';

export type AppOptions = { /** Leave out to keep everything in memory. */ dataFolder?: string; models: Models; modelOrder: string[]; /** Waits until another AI call may start. */ aiTurn?: () => Promise<void>; clock?: Clock; engine?: EngineOptions };

/** Two copies on the same data would both answer everything. The system frees this lock by itself if the program crashes. */
function claim(folder: string): () => void {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const lock = new Database(join(folder, 'running.lock'), { timeout: 0 });
  try { lock.exec('BEGIN EXCLUSIVE'); } catch (error) {
    lock.close();
    if ((error as { code?: string }).code !== 'SQLITE_BUSY') throw error;
    throw new Refused('The bot is already running in another window. Use that one, or close it first.');
  }
  return () => { lock.close(); };
}

/** Puts the modules together. This is the only place that knows about all of them. */
export function openApp({ dataFolder, models, modelOrder, aiTurn, clock = realClock, engine: engineOptions }: AppOptions) {
  const release = dataFolder ? claim(dataFolder) : () => {};
  const db = openDb(dataFolder ? join(dataFolder, 'app.db') : ':memory:', [projectsSchema, interfacesSchema, boardSchema, knowledgeSchema, wakeupsSchema, agentSchema]);
  const users = openUsers(db);
  let interfaces: Interfaces;
  const projects = openProjects(db, { hasInterface: (id) => interfaces.list(id).some((c) => !c.builtIn), created: (id) => { interfaces.addOwnLines(id); } });
  const files = dataFolder ? diskStore(join(dataFolder, 'files')) : memoryStore();
  interfaces = openInterfaces(db, { projects, files, clock });
  const [terminal, web] = [openLine('terminal', clock), openLine('web', clock)];
  for (const line of [terminal, web]) void interfaces.addAdapter(line.adapter);
  // A project from before there was a web line gets one.
  for (const project of projects.list()) interfaces.addOwnLines(project.id);

  const boards = new Map<string, Board>();
  const board = (project: string): Board => {
    if (!boards.has(project)) boards.set(project, openBoard(db, project, projects.people(project), clock));
    return boards.get(project)!;
  };
  const knowledges = new Map<string, Knowledge>();
  const knowledge = (project: string): Knowledge => {
    if (!knowledges.has(project)) knowledges.set(project, openKnowledge(db, project, projects.people(project), clock));
    return knowledges.get(project)!;
  };
  const wakeups = openWakeUps(db, clock);
  const accounts = openAccounts(models, modelOrder, () => clock.now().getTime(), aiTurn);
  const engine = createEngine({ projects, interfaces, board, knowledge, wakeups, accounts, store: openStore(db), media: openMedia(files), skills: loadSkills(), clock }, engineOptions);
  const closing = new AbortController();
  return {
    clock, /** Aborted first when the application stops, so nothing keeps waiting. */ closing: closing.signal,
    db, users, projects, interfaces, terminal, web, board, knowledge, wakeups, accounts, engine,
    async close() {
      closing.abort();
      await engine.stop();
      await Promise.all(interfaces.adapters().map((adapter) => adapter.stop()));
      db.close();
      release();
    },
  };
}
export type App = ReturnType<typeof openApp>;
