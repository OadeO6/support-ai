import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Models } from '@earendil-works/pi-ai';
import { builtinModels } from '@earendil-works/pi-ai/providers/all';

/** Keys live outside the project folder, so they can't be saved with the code by accident. */
export const KEY_FILE = join(homedir(), '.config', 'support-assistant', 'env');

/** Tried in this order. Override with SUPPORT_MODELS=provider/model,provider/model. */
const DEFAULT_MODELS = 'opencode-go/glm-5.3-flash,opencode-go/gpt-6-luna';

export function loadModels(): { models: Models; order: string[] } {
  if (existsSync(KEY_FILE)) process.loadEnvFile(KEY_FILE);
  const order = (process.env.SUPPORT_MODELS || DEFAULT_MODELS).split(',').map((name) => name.trim()).filter(Boolean);
  if (order.some((name) => name.startsWith('opencode-go/')) && !process.env.OPENCODE_API_KEY) {
    throw new Error(`There is no OpenCode Go key yet. Add it to ${KEY_FILE}`);
  }
  return { models: builtinModels(), order };
}
