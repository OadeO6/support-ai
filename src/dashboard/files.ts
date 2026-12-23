// Files going to and from the pages. They come from strangers, so nothing in them may run.
import type { Context } from 'hono';
import type { StoredFile } from '../interfaces/index.ts';
import { Problem } from './http.ts';

const MAX_FILE = 20 * 1024 * 1024;
/** Several files at once, and the most anyone can send in one go. */
export const MAX_FORM = 6 * MAX_FILE;
const tooLarge = () => new Problem(413, 'That file is too large. The most is 20 MB.');
/** What a browser can show without running anything in it. Everything else is downloaded. */
const SHOWN = /^(image\/(png|jpeg|gif|webp)|application\/pdf|audio\/[\w.+-]+)$/;

/** The files in a form that was sent, under the name `file`, and its other fields. */
export async function received(c: Context): Promise<{ files: { name: string; mime: string; data: Uint8Array }[]; text: string; key: string | undefined }> {
  if (Number(c.req.header('content-length') ?? 0) > MAX_FORM) throw tooLarge();
  const { file = [], text = '', key } = await c.req.parseBody({ all: true });
  const files = (Array.isArray(file) ? file : [file]).filter((f) => f instanceof File);
  if (files.some((f) => f.size === 0)) throw new Problem(400, 'It is empty.');
  if (files.some((f) => f.size > MAX_FILE)) throw tooLarge();
  return {
    /** The page's own name for it. Sent again because the answer got lost, it is not saved twice. */
    key: typeof key === 'string' && /^[\w-]{8,64}$/.test(key) ? key : undefined,
    // A browser sends a form's lines the way Windows ends them.
    text: typeof text === 'string' ? text.replaceAll('\r\n', '\n').trim() : '',
    files: await Promise.all(files.map(async (f) => ({ name: f.name.slice(-120), mime: f.type || 'application/octet-stream', data: new Uint8Array(await f.arrayBuffer()) }))),
  };
}

export function sendFile(c: Context, found: { file: StoredFile; data: Uint8Array } | undefined) {
  if (!found) throw new Problem(404, 'There is no such file.');
  const { id, name } = found.file;
  // Chat apps add how a voice note is encoded, as in "audio/ogg; codecs=opus".
  const mime = found.file.mime.split(';')[0]!.trim();
  // Asked for each time, so it is gone after signing out. What has an ID never changes, so it is sent only once.
  const headers = { 'cache-control': 'private, no-cache', etag: `"${id}"` };
  if (c.req.header('if-none-match') === headers.etag) return c.body(null, 304, headers);
  const shown = SHOWN.test(mime);
  return c.body(new Uint8Array(found.data), 200, {
    ...headers, 'content-type': shown ? mime : 'application/octet-stream',
    'content-disposition': `${shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name)}`,
  });
}
