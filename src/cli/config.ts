import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Models } from '@earendil-works/pi-ai';
import { builtinModels } from '@earendil-works/pi-ai/providers/all';

/** Keys live outside the project folder, so they can't be saved with the code by accident. */
export const KEY_FILE = join(homedir(), '.config', 'support-assistant', 'env');

/**
 * The accounts we know how to use, best first. Free ones are for made-up test conversations only: they are limited,
 * and what is sent may be used to improve the provider's products.
 */
const ACCOUNTS = [
  { key: 'OPENCODE_API_KEY', provider: 'opencode-go', models: ['opencode-go/glm-5.3-flash', 'opencode-go/gpt-6-luna'], perMinute: undefined, testOnly: false },
  { key: 'NVIDIA_API_KEY', provider: 'nvidia', models: ['nvidia/z-ai/glm-5.3-flash', 'nvidia/minimaxai/minimax-m3.1-flash'], perMinute: 30, testOnly: true },
  { key: 'GEMINI_API_KEY', provider: 'google', models: ['google/gemini-3.5-flash-lite'], perMinute: 12, testOnly: true },
];

/** Uses `chosen`, or SUPPORT_MODELS=provider/model,provider/model, or the first account that has a key. */
export function loadModels(chosen?: string): { models: Models; order: string[]; perMinute: number | undefined; testOnly: boolean } {
  if (existsSync(KEY_FILE)) process.loadEnvFile(KEY_FILE);
  const asked = (chosen ?? process.env.SUPPORT_MODELS ?? '').split(',').map((name) => name.trim()).filter(Boolean);
  const account = asked.length > 0 ? ACCOUNTS.find((a) => asked[0]!.startsWith(`${a.provider}/`)) : ACCOUNTS.find((a) => process.env[a.key]);
  if (asked.length === 0 && !account) throw new Error(`There is no AI key yet. Add one to ${KEY_FILE}`);
  if (account && !process.env[account.key]) throw new Error(`${account.key} is empty in ${KEY_FILE}`);
  return { models: builtinModels(), order: asked.length > 0 ? asked : account!.models, perMinute: account?.perMinute, testOnly: account?.testOnly ?? false };
}
