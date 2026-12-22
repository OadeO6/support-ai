import { Worker } from 'node:worker_threads';
import type { FileStore } from '../shared/files.ts';

export type Pdf = { pages: number; /** Text of each page, up to MAX_PAGES. Empty for a scanned page. */ text: string[] };

export interface Media {
  /** Converted once, then kept. Undefined if the file can't be read as a PDF. `key` identifies the file in the store. */
  pdf(key: string, data: () => Promise<Uint8Array | undefined>): Promise<Pdf | undefined>;
  /** One page as a PNG image. Pages count from 1. */
  page(key: string, page: number, data: () => Promise<Uint8Array | undefined>): Promise<Uint8Array | undefined>;
}

export const MAX_PAGES = 200;
const TIME_LIMIT = 30_000;

type Job = { data: Uint8Array; task: 'text'; maxPages: number } | { data: Uint8Array; task: 'image'; page: number };

/** PDFs come from strangers, so each is read in a separate worker with limited time and memory. */
function inWorker<T>(job: Job): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pdf-worker.ts', import.meta.url), { workerData: job, resourceLimits: { maxOldGenerationSizeMb: 512 }, stdout: true, stderr: true });
    const timer = setTimeout(() => { reject(new Error('The PDF took too long to read.')); void worker.terminate(); }, TIME_LIMIT);
    const end = (work: () => void) => { clearTimeout(timer); work(); void worker.terminate(); };
    worker.once('message', (result: { ok: true; value: T } | { ok: false; error: string }) => end(() => (result.ok ? resolve(result.value) : reject(new Error(result.error)))));
    worker.once('error', (error) => end(() => reject(error)));
    worker.once('exit', () => end(() => reject(new Error('The PDF reader stopped.'))));
  });
}

export function openMedia(files: FileStore): Media {
  const working = new Map<string, Promise<any>>();
  /** Two chats asking for the same page at once share the work. */
  const once = <T>(name: string, work: () => Promise<T>): Promise<T> => {
    const current = working.get(name) ?? work().finally(() => working.delete(name));
    working.set(name, current);
    return current;
  };
  return {
    pdf: (key, data) => once(`${key}-text`, async () => {
      const saved = await files.get(`${key}-text`);
      if (saved) return JSON.parse(Buffer.from(saved).toString('utf8')) as Pdf;
      const bytes = await data();
      if (!bytes) return undefined;
      try {
        const result = await inWorker<Pdf>({ data: bytes, task: 'text', maxPages: MAX_PAGES });
        await files.put(`${key}-text`, Buffer.from(JSON.stringify(result)));
        return result;
      } catch (error) { console.error(`PDF ${key} could not be read`, (error as Error).message); return undefined; }
    }),
    page: (key, page, data) => once(`${key}-p${page}`, async () => {
      const saved = await files.get(`${key}-p${page}`);
      if (saved) return saved;
      const bytes = await data();
      if (!bytes) return undefined;
      try {
        const image = await inWorker<Uint8Array>({ data: bytes, task: 'image', page });
        await files.put(`${key}-p${page}`, image);
        return image;
      } catch (error) { console.error(`page ${page} of PDF ${key} could not be drawn`, (error as Error).message); return undefined; }
    }),
  };
}
