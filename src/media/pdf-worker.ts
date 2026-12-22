import { parentPort, workerData } from 'node:worker_threads';
import { extractText, getDocumentProxy, renderPageAsImage } from 'unpdf';

/** Wide enough to read small print on a receipt, small enough not to waste AI allowance. */
const WIDTH = 1000;

async function work(): Promise<unknown> {
  const { data, task, page, maxPages } = workerData as { data: Uint8Array; task: 'text' | 'image'; page: number; maxPages: number };
  const document = await getDocumentProxy(new Uint8Array(data));
  if (task === 'text') {
    const { totalPages, text } = await extractText(document, { mergePages: false });
    return { pages: totalPages, text: text.slice(0, maxPages).map((t) => t.trim()) };
  }
  if (page < 1 || page > document.numPages) throw new Error(`There is no page ${page}.`);
  return new Uint8Array(await renderPageAsImage(new Uint8Array(data), page, { canvasImport: () => import('@napi-rs/canvas'), width: WIDTH }));
}

work().then((value) => parentPort!.postMessage({ ok: true, value }), (error) => parentPort!.postMessage({ ok: false, error: String(error?.message ?? error) }));
