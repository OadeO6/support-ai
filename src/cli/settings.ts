import Database from 'better-sqlite3';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openProjects, type Project } from '../projects/index.ts';
import { DATA } from './config.ts';

type Settings = { defaultProject?: string };

const path = (folder: string) => join(folder, 'cli.json');
const read = (folder: string): Settings => { try { return JSON.parse(readFileSync(path(folder), 'utf8')); } catch { return {}; } };

export function setDefault(project: Project, folder = DATA): void {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  writeFileSync(path(folder), `${JSON.stringify({ ...read(folder), defaultProject: project.id }, null, 2)}\n`, { mode: 0o600 });
}
/** The project that opens when none is named. Until one is chosen, it is the first. */
export function defaultOf(projects: Project[], folder = DATA): Project | undefined {
  const { defaultProject } = read(folder);
  const open = projects.filter((p) => p.state !== 'archived');
  return open.find((p) => p.id === defaultProject) ?? open[0];
}
export const findProject = (projects: Project[], name: string | undefined) => projects.find((p) => p.name.toLowerCase() === name?.trim().toLowerCase());

/** Reads the projects without starting the bot, so it also works while the chat is open in another window. */
export function savedProjects(folder = DATA): Project[] {
  const file = join(folder, 'app.db');
  if (!existsSync(file)) return [];
  const db = new Database(file, { readonly: true });
  try { return openProjects(db, { hasInterface: () => false }).list(); } catch { return []; } finally { db.close(); }
}

/** Puts one model first. The other accounts stay behind it, in case it fails or reaches its limit. */
export const withFirst = (order: string[], name: string) => {
  const account = name.slice(0, name.indexOf('/'));
  return [name, ...order.filter((n) => n !== name && !n.startsWith(`${account}/`))];
};
export const shortModel = (name: string) => name.slice(name.lastIndexOf('/') + 1);
export const stateText = (project: Project) => ({ draft: 'not published yet', published: 'published', paused: 'paused', archived: 'archived' })[project.state];
