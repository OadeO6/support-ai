import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Models } from '@earendil-works/pi-ai';
import { builtinModels } from '@earendil-works/pi-ai/providers/all';
import { fileLogins } from '../accounts/logins.ts';

/** Keys and logins live outside the project folder, so they can't be saved with the code by accident. */
export const PRIVATE = join(homedir(), '.config', 'support-assistant');
export const KEY_FILE = join(PRIVATE, 'env');
export const LOGIN_FILE = join(PRIVATE, 'logins.json');

export const allModels = () => builtinModels({ credentials: fileLogins(LOGIN_FILE) });
const signedIn = (provider: string) => existsSync(LOGIN_FILE) && provider in JSON.parse(readFileSync(LOGIN_FILE, 'utf8'));

/**
 * The accounts we know how to use, best first. Free ones are for made-up test conversations only: they are limited,
 * and what is sent may be used to improve the provider's products.
 */
const ACCOUNTS = [
  { key: 'OPENCODE_API_KEY', provider: 'opencode-go', models: ['opencode-go/glm-5.3-flash', 'opencode-go/gpt-6-luna'], perMinute: undefined, testOnly: false },
  { key: 'ChatGPT login', provider: 'openai', models: ['openai/gpt-6-luna', 'openai/gpt-6.1-terra'], perMinute: undefined, testOnly: false },
  { key: 'NVIDIA_API_KEY', provider: 'nvidia', models: ['nvidia/z-ai/glm-5.3-flash', 'nvidia/minimaxai/minimax-m3.1-flash'], perMinute: 30, testOnly: true },
  { key: 'GEMINI_API_KEY', provider: 'google', models: ['google/gemini-3.5-flash-lite'], perMinute: 12, testOnly: true },
];

const ready = (account: (typeof ACCOUNTS)[number]) => (account.provider === 'openai' ? signedIn('openai') : Boolean(process.env[account.key]));

/** Uses `chosen`, or SUPPORT_MODELS=provider/model,provider/model, or the first account that has a key. */
export function loadModels(chosen?: string): { models: Models; order: string[]; perMinute: number | undefined; testOnly: boolean } {
  if (existsSync(KEY_FILE)) process.loadEnvFile(KEY_FILE);
  const asked = (chosen ?? process.env.SUPPORT_MODELS ?? '').split(',').map((name) => name.trim()).filter(Boolean);
  const account = asked.length > 0 ? ACCOUNTS.find((a) => asked[0]!.startsWith(`${a.provider}/`)) : ACCOUNTS.find(ready);
  if (asked.length === 0 && !account) throw new Error(`There is no AI account yet. Run ./support login for ChatGPT, or add a key to ${KEY_FILE}`);
  if (account && !ready(account)) throw new Error(account.provider === 'openai' ? 'You are not signed in to ChatGPT. Run ./support login' : `${account.key} is empty in ${KEY_FILE}`);
  return { models: allModels(), order: asked.length > 0 ? asked : account!.models, perMinute: account?.perMinute, testOnly: account?.testOnly ?? false };
}
