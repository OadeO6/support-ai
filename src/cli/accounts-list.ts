import type { MutableModels } from '@earendil-works/pi-ai';

export type Choice = { provider: string; name: string; how: 'oauth' | 'api_key' };

/**
 * Left out because Pi signs in to them by presenting itself as the company's own app (Claude Code, and Copilot in VS Code).
 * Their API keys still work. `openai-codex` is replaced by the newer ChatGPT sign-in under `openai`.
 */
const LEFT_OUT = ['anthropic', 'github-copilot', 'openai-codex'];

/** Everything that can be signed in to: plans first, then accounts that use a key. Comes from Pi, so it grows with Pi. */
export function choices(models: MutableModels): Choice[] {
  const providers = [...models.getProviders()].filter((p) => models.getModels(p.id).length > 0);
  const plans = providers.filter((p) => p.auth.oauth && !LEFT_OUT.includes(p.id)).map((p): Choice => ({ provider: p.id, name: p.auth.oauth!.name, how: 'oauth' }));
  const keys = providers.filter((p) => p.auth.apiKey?.login).map((p): Choice => ({ provider: p.id, name: `${p.name} key`, how: 'api_key' }));
  return [...plans, ...keys];
}
