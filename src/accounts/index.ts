import type { StreamFn } from '@earendil-works/pi-agent-core';
import type { Api, Model, Models } from '@earendil-works/pi-ai';

/** Why an AI call failed, which decides how long to leave that account alone. */
export type Failure = 'limit' | 'login' | 'temporary';
const REST: Record<Failure, number> = { limit: 15 * 60_000, login: 60 * 60_000, temporary: 60_000 };

export function failureKind(message: string): Failure {
  if (/\b(402|429)\b|quota|rate.?limit|usage limit|too many requests|insufficient|credit|billing/i.test(message)) return 'limit';
  if (/\b(401|403)\b|api.?key|unauthori[sz]ed|forbidden|not configured|no auth|log.?in|expired/i.test(message)) return 'login';
  return 'temporary';
}

/** The AI models a deployment may use, in order of preference, given as 'provider/model'. */
export interface Accounts {
  readonly models: Models;
  /** Makes one AI call, waiting its turn if calls are paced. */
  readonly stream: StreamFn;
  /** Models worth trying now, best first. Rested accounts come before ones that just failed. */
  candidates(needs: { images: boolean }): Model<Api>[];
  /** The names in use, first choice first. */
  order(): string[];
  /** Changes the order for the next AI call on. */
  use(order: string[]): void;
  failed(model: Model<Api>, message: string): Failure;
  worked(model: Model<Api>): void;
}

/** Spreads calls out so no more than `perMinute` start in any minute. */
export function pace(perMinute: number): () => Promise<void> {
  let next = 0;
  return async () => {
    const at = Math.max(Date.now(), next);
    next = at + 60_000 / perMinute;
    if (at > Date.now()) await new Promise((resolve) => setTimeout(resolve, at - Date.now()));
  };
}

export function openAccounts(models: Models, order: string[], now: () => number = Date.now, turn?: () => Promise<void>): Accounts {
  const resting = new Map<string, number>();
  const find = (names: string[]) => names.map((name) => {
    const slash = name.indexOf('/');
    const model = models.getModel(name.slice(0, slash), name.slice(slash + 1));
    if (!model) throw new Error(`Unknown AI model "${name}". Use provider/model.`);
    return model;
  });
  let chosen = find(order);
  if (chosen.length === 0) throw new Error('No AI model is set.');
  return {
    models,
    async stream(model, context, options) {
      await turn?.();
      return models.streamSimple(model, context, options);
    },
    candidates({ images }) {
      const usable = images ? chosen.filter((m) => m.input.includes('image')) : chosen;
      // If none can see images, the text is still worth handling.
      const list = usable.length > 0 ? usable : chosen;
      return list.filter((m) => (resting.get(m.provider) ?? 0) <= now());
    },
    order: () => chosen.map((m) => `${m.provider}/${m.id}`),
    use(names) { if (names.length > 0) chosen = find(names); },
    failed(model, message) {
      const kind = failureKind(message);
      resting.set(model.provider, now() + REST[kind]);
      return kind;
    },
    worked: (model) => { resting.delete(model.provider); },
  };
}
