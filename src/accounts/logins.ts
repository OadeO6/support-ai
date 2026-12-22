import type { AuthOperationOptions, Credential, CredentialStore } from '@earendil-works/pi-ai';
import { mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const STALE = 60_000;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Keeps logins in one private file. A login is renewed with a token that works only once, so a renewal holds a lock:
 * otherwise the bot and a test run could renew at the same moment and sign each other out.
 */
export function fileLogins(path: string): CredentialStore {
  const lock = `${path}.lock`;
  const load = async (): Promise<Record<string, Credential>> => {
    try { return JSON.parse(await readFile(path, 'utf8')); } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
      throw error;
    }
  };
  const save = async (all: Record<string, Credential>) => {
    const next = `${path}.${process.pid}.new`;
    await writeFile(next, JSON.stringify(all, null, 2), { mode: 0o600 });
    await rename(next, path);
  };
  const locked = async <T>(work: () => Promise<T>, signal?: AbortSignal): Promise<T> => {
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    for (;;) {
      signal?.throwIfAborted();
      try { await (await open(lock, 'wx', 0o600)).close(); break; } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        // Left behind by a process that died.
        const age = await stat(lock).then((s) => Date.now() - s.mtimeMs, () => 0);
        if (age > STALE) await rm(lock, { force: true }); else await pause(50);
      }
    }
    try { return await work(); } finally { await rm(lock, { force: true }); }
  };
  return {
    read: async (provider: string) => (await load())[provider],
    list: async () => Object.entries(await load()).map(([providerId, { type }]) => ({ providerId, type })),
    modify: (provider: string, change: (current: Credential | undefined) => Promise<Credential | undefined>, options?: AuthOperationOptions) => locked(async () => {
      const all = await load();
      const next = await change(all[provider]);
      if (next === undefined) return all[provider];
      await save({ ...all, [provider]: next });
      return next;
    }, options?.signal),
    delete: (provider: string, options?: AuthOperationOptions) => locked(async () => {
      const { [provider]: _, ...rest } = await load();
      await save(rest);
    }, options?.signal),
  };
}
