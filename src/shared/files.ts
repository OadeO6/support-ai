import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Where file contents are kept. The database holds only their details, so the store can be swapped. */
export interface FileStore {
  put(id: string, data: Uint8Array): Promise<void>;
  get(id: string): Promise<Uint8Array | undefined>;
}

export function diskStore(folder: string): FileStore {
  const path = (id: string) => {
    if (!/^[a-z0-9-]+$/i.test(id)) throw new Error(`Bad file id: ${id}`);
    return join(folder, id);
  };
  return {
    async put(id, data) {
      await mkdir(folder, { recursive: true, mode: 0o700 });
      await writeFile(path(id), data, { mode: 0o600 });
    },
    async get(id) {
      try { return await readFile(path(id)); } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
        throw error;
      }
    },
  };
}

export function memoryStore(): FileStore {
  const files = new Map<string, Uint8Array>();
  return { put: async (id, data) => { files.set(id, data); }, get: async (id) => files.get(id) };
}
