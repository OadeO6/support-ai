import { builtinModels } from '@earendil-works/pi-ai/providers/all';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choices } from '../../src/cli/accounts-list.ts';
import { SUGGESTED } from '../../src/cli/config.ts';

test('every account Pi supports can be connected, except by posing as another app', () => {
  const models = builtinModels();
  const all = choices(models);
  const has = (provider: string, how: string) => all.some((c) => c.provider === provider && c.how === how);
  for (const plan of ['openai', 'xai', 'kimi-coding', 'meta', 'openrouter']) assert.ok(has(plan, 'oauth'), plan);
  for (const key of ['opencode-go', 'minimax', 'nvidia', 'google', 'anthropic', 'qwen-token-plan-individual', 'zai']) assert.ok(has(key, 'api_key'), key);
  assert.ok(!has('anthropic', 'oauth') && !has('github-copilot', 'oauth'));
  assert.ok(all.length > 35);
  for (const [provider, id] of Object.entries(SUGGESTED)) assert.ok(models.getModel(provider, id), `${provider}/${id}`);
});
