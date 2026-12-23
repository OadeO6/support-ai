// Files going to and from the pages. They come from strangers, so nothing in them may run.
import type { Context } from 'hono';
import type { StoredFile } from '../interfaces/index.ts';
import { Problem } from './http.ts';

const MAX_FILE = 20 * 1024 * 1024;
const tooLarge = () => new Problem(413, 'That file is too large. The most is 20 MB.');
/** What a browser can show without running anything in it. Everything else is downloaded. */
const SHOWN = /^(image\/(png|jpeg|gif|webp)|application\/pdf|audio\/[\w.+-]+)$/;

/** The files in a form that was sent, under the name `file`, and its other fields. */
export async function received(c: Context): Promise<{ files: { name: string; mime: string; data: Uint8Array }[]; text: string }> {
  if (Number(c.req.header('content-length') ?? 0) > 6 * MAX_FILE) throw tooLarge();
  const { file = [], text = '' } = await c.req.parseBody({ all: true });
  const files = (Array.isArray(file) ? file : [file]).filter((f) => f instanceof File && f.size > 0) as File[];
  if (files.some((f) => f.size > MAX_FILE)) throw tooLarge();
  return {
    text: typeof text === 'string' ? text.trim() : '',
    files: await Promise.all(files.map(async (f) => ({ name: f.name.slice(-120), mime: f.type || 'application/octet-stream', data: new Uint8Array(await f.arrayBuffer()) }))),
  };
}

export function sendFile(c: Context, found: { file: StoredFile; data: Uint8Array } | undefined) {
  if (!found) throw new Problem(404, 'There is no such file.');
  const { name, mime } = found.file;
  const shown = SHOWN.test(mime);
  return c.body(new Uint8Array(found.data), 200, {
    'content-type': shown ? mime : 'application/octet-stream', 'cache-control': 'private, max-age=3600',
    'content-disposition': `${shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name)}`,
  });
}
