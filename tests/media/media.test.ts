import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openMedia } from '../../src/media/index.ts';
import { memoryStore } from '../../src/shared/files.ts';
import { makePdf } from './pdf.ts';

test('a PDF gives the text of each page and a picture of it, and is converted once', async () => {
  const media = openMedia(memoryStore());
  let reads = 0;
  const data = async () => { reads++; return makePdf(['Amount paid: 15000', '']); };
  const pdf = (await media.pdf('f1', data))!;
  assert.deepEqual(pdf, { pages: 2, text: ['Amount paid: 15000', ''] });
  const image = (await media.page('f1', 1, data))!;
  assert.deepEqual([...image.slice(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  await media.pdf('f1', data); await media.page('f1', 1, data);
  assert.equal(reads, 2);
  assert.equal(await media.page('f1', 9, data), undefined);
});

test('a broken file is reported as unreadable instead of crashing', async () => {
  const silenced = console.error; console.error = () => {};
  const media = openMedia(memoryStore());
  assert.equal(await media.pdf('f2', async () => new TextEncoder().encode('this is not a pdf')), undefined);
  assert.equal(await media.pdf('f3', async () => undefined), undefined);
  console.error = silenced;
});
