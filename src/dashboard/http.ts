// What every route shares: checking what was sent, and turning a refusal into an answer the page can show.
import { compile, type JsonSchema, type Static } from '@earendil-works/pi-schema';
import type { Context, MiddlewareHandler } from 'hono';
import { validator } from 'hono/validator';
import type { Person, Project, User } from '../projects/index.ts';
import type { Change } from '../shared/change.ts';

export type SignedIn = { Variables: { user: User } };
export type InProject = { Variables: { user: User; project: Project; me: Person } };

/** Shown to the person as it is, so say what to do. */
export class Problem extends Error {
  readonly status: 400 | 401 | 403 | 404 | 412 | 413 | 429;
  constructor(status: Problem['status'], message: string) { super(message); this.status = status; }
}

/** Reads a JSON body and refuses anything the schema doesn't describe. */
export function body<S extends JsonSchema>(schema: S) {
  const known = compile(schema);
  return validator('json', (value): Static<S> => {
    const result = known.validate(value);
    if (!result.ok) throw new Problem(400, 'The page sent something this server doesn\'t understand. Reload the page and try again.');
    return result.value as Static<S>;
  });
}

/** Whole numbers in an address, such as an issue's. */
export function numberIn(c: Context, name: string): number {
  const value = Number(c.req.param(name));
  if (!Number.isSafeInteger(value) || value < 1) throw new Problem(404, 'There is nothing at this address.');
  return value;
}

/** Every change made on a page is the signed-in person's own word. */
export const changeBy = (me: Person): Change => ({ actor: { kind: 'person', personId: me.id }, source: 'dashboard' });

/** Another site must not be able to make someone's browser change things here. */
export const sameSite: MiddlewareHandler = async (c, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const from = c.req.header('sec-fetch-site');
    const origin = c.req.header('origin');
    const own = from !== undefined ? from === 'same-origin' : origin !== undefined && URL.canParse(origin) && new URL(origin).host === c.req.header('host');
    if (!own) throw new Problem(403, 'That request came from another site.');
  }
  await next();
};
