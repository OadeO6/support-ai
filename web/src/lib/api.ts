import { hc, type ClientResponse } from 'hono/client';
import type { Api } from '../../../src/dashboard/index.ts';

export type { Activity, Card, Changed, Choice, DetailShown, DraftShown, FileShown, FullIssue, IssueLink, Noted, Related, Said, WaitShown, Who } from '../../../src/dashboard/index.ts';

/** Every address of the server with what it takes and gives. The types come from the server's own code, so the two can't drift apart. */
export const api = hc<Api>('/api');

/** Why something didn't work, in words for the person. `status` is 0 when the server couldn't be reached. */
export class Failed extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** The answer, or a `Failed` that says why there is none. */
export async function ask<T>(request: Promise<ClientResponse<T>>): Promise<T> {
  let response: ClientResponse<T>;
  try { response = await request; } catch { throw new Failed(0, 'No connection. Check it and try again.'); }
  if (response.ok) return await response.json() as T;
  const problem = await response.json().catch(() => null) as { error?: string } | null;
  throw new Failed(response.status, problem?.error ?? 'Something went wrong. Try again in a moment.');
}

/** For a form with files, which the typed client can't send. */
export async function send<T>(path: string, form: FormData): Promise<T> {
  return ask(fetch(`/api${path}`, { method: 'POST', body: form }) as Promise<ClientResponse<T>>);
}
