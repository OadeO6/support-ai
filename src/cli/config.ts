import type { Models } from '@earendil-works/pi-ai';
import { builtinModels } from '@earendil-works/pi-ai/providers/all';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileLogins } from '../accounts/logins.ts';

/** Keys, logins and the chosen models live outside the project folder, so they can't be saved with the code by accident. */
export const PRIVATE = process.env.SUPPORT_PRIVATE || join(homedir(), '.config', 'support-assistant');
/** The real system's database and files. Never saved with the code. */
export const DATA = process.env.SUPPORT_DATA || join(import.meta.dirname, '..', '..', 'data');
export const KEY_FILE = join(PRIVATE, 'env');
const ORDER_FILE = join(PRIVATE, 'models.json');

/** A sensible first choice for some accounts. Any other account and model works too; these only save a decision. */
export const SUGGESTED: Record<string, string> = {
  'opencode-go': 'glm-5.3-flash', openai: 'gpt-6-luna', minimax: 'MiniMax-M3.1-Flash', nvidia: 'z-ai/glm-5.3-flash', google: 'gemini-3.5-flash-lite',
};
/** Calls a minute that free accounts allow, with some room to spare. */
const FREE_LIMITS: Record<string, number> = { nvidia: 30, google: 12 };

/** Every account type Pi supports, with whatever has been signed in to on this machine. */
export function allModels() {
  if (existsSync(KEY_FILE)) process.loadEnvFile(KEY_FILE);
  return builtinModels({ credentials: fileLogins(join(PRIVATE, 'logins.json')) });
}

export const readOrder = (): string[] => (existsSync(ORDER_FILE) ? JSON.parse(readFileSync(ORDER_FILE, 'utf8')) : []);
export function saveOrder(order: string[]): void {
  mkdirSync(PRIVATE, { recursive: true, mode: 0o700 });
  writeFileSync(ORDER_FILE, `${JSON.stringify(order, null, 2)}\n`, { mode: 0o600 });
}
export const splitName = (name: string) => ({ provider: name.slice(0, name.indexOf('/')), id: name.slice(name.indexOf('/') + 1) });

/** Uses `chosen`, or the saved order, or the suggested model of each account that is signed in. */
export async function loadModels(chosen?: string): Promise<{ models: Models; order: string[]; perMinute: number | undefined }> {
  const models = allModels();
  let order = (chosen ?? process.env.SUPPORT_MODELS ?? '').split(',').map((name) => name.trim()).filter(Boolean);
  if (order.length === 0) order = readOrder();
  if (order.length === 0) {
    const ready = new Set((await models.getAvailable()).map((m) => m.provider));
    order = Object.entries(SUGGESTED).filter(([provider]) => ready.has(provider)).map(([provider, id]) => `${provider}/${id}`);
  }
  if (order.length === 0) throw new Error('No AI account is set up yet. Run ./support login');
  const limits = order.flatMap((name) => FREE_LIMITS[splitName(name).provider] ?? []);
  return { models, order, perMinute: limits.length ? Math.min(...limits) : undefined };
}
