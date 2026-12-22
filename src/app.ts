import type { Models } from '@earendil-works/pi-ai';
import { join } from 'node:path';
import { openAccounts } from './accounts/index.ts';
import { createEngine, type EngineOptions } from './agent/engine.ts';
import { agentSchema, openStore } from './agent/store.ts';
import { boardSchema, openBoard, type Board } from './board/index.ts';
import { interfacesSchema, openInterfaces, type Interfaces } from './interfaces/index.ts';
import { knowledgeSchema, openKnowledge, type Knowledge } from './knowledge/index.ts';
import { openMedia } from './media/index.ts';
import { openProjects, openUsers, projectsSchema } from './projects/index.ts';
import { openDb } from './shared/db.ts';
import { diskStore, memoryStore } from './shared/files.ts';
import { realClock, type Clock } from './shared/time.ts';
import { openWakeUps, wakeupsSchema } from './wakeups/index.ts';

export type AppOptions = { /** Leave out to keep everything in memory. */ dataFolder?: string; models: Models; modelOrder: string[]; /** Waits until another AI call may start. */ aiTurn?: () => Promise<void>; clock?: Clock; engine?: EngineOptions };

/** Puts the modules together. This is the only place that knows about all of them. */
export function openApp({ dataFolder, models, modelOrder, aiTurn, clock = realClock, engine: engineOptions }: AppOptions) {
  const db = openDb(dataFolder ? join(dataFolder, 'app.db') : ':memory:', [projectsSchema, interfacesSchema, boardSchema, knowledgeSchema, wakeupsSchema, agentSchema]);
  const users = openUsers(db);
  let interfaces: Interfaces;
  const projects = openProjects(db, { hasInterface: (id) => interfaces.list(id).length > 0 });
  const files = dataFolder ? diskStore(join(dataFolder, 'files')) : memoryStore();
  interfaces = openInterfaces(db, { projects, files, clock });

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
  const engine = createEngine({ projects, interfaces, board, knowledge, wakeups, accounts, store: openStore(db), media: openMedia(files), clock }, engineOptions);
  return {
    db, users, projects, interfaces, board, knowledge, wakeups, accounts, engine,
    async close() {
      await engine.stop();
      await Promise.all(interfaces.adapters().map((adapter) => adapter.stop()));
      db.close();
    },
  };
}
export type App = ReturnType<typeof openApp>;
