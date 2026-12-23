import assert from 'node:assert/strict';
import { test } from 'node:test';
import { waitKey } from '../../src/board/index.ts';
import type { Change } from '../../src/shared/change.ts';
import { done } from '../agent/setup.ts';
import { ada } from '../helpers.ts';
import { withPages } from './setup.ts';

const bot = (source: string, onWordOf?: string): Change => ({ actor: { kind: 'bot' }, source, ...(onWordOf && { onWordOf }) });

test('the board shows what is open by name, what each waits for, and only the latest that is finished', async () => {
  const t = await withPages();
  t.script(...Array.from({ length: 8 }, () => done()));
  await t.chat.say('g-support', ada, 'I paid but no camp ID');
  t.board.create({ title: 'No camp ID', submitter: { id: 'c1', name: 'Ada' }, labels: ['Camp ID'], waiting: [{ kind: 'detail', what: 'Payment reference' }, { kind: 'approval', what: 'Approval', who: t.p.admin }], interfaceId: t.support.id }, bot('m1'));
  await t.pass(3 * 86_400_000);
  t.board.create({ title: 'Wrong name', submitter: { id: null, name: 'Bola' }, labels: ['Name'] }, bot('m2'));
  t.board.update(2, { assignee: t.p.tunde }, t.word);
  for (let i = 0; i < 25; i++) t.board.update(t.board.create({ title: `Done ${i}`, submitter: { id: null, name: 'X' } }, bot(`m${10 + i}`)).number, { status: 'resolved' }, t.word);
  const { body } = await t.admin.get(`${t.base}/board`);
  assert.deepEqual(body.counts, { open: 2, mine: 0, waiting: 1 });
  assert.deepEqual([body.resolved.total, body.resolved.week, body.resolved.issues.length], [25, 25, 25]);
  const [name, id] = body.open;
  assert.deepEqual([name.assignee, name.reporter], [{ id: t.p.tunde, name: 'Tunde' }, { id: null, name: 'Bola' }]);
  assert.deepEqual(id.waiting.map((w: any) => [w.what, w.who.name, w.reporter, w.late]), [['Payment reference', 'Ada', true, true], ['Approval', 'Admin', false, true]]);
  const seen = async (query: string) => (await t.admin.get(`${t.base}/board?${query}`)).body.open.map((i: any) => i.number);
  assert.deepEqual([await seen('label=camp_id'), await seen('assignee=nobody'), await seen(`assignee=${t.p.tunde}`), await seen('reporter=Bola'), await seen(`waiting=${t.p.admin}`), await seen('approval'), await seen('label=Name&label=Camp%20ID'), await seen('label=Name&approval')],
    [[1], [1], [2], [2], [1], [1], [2, 1], []]);
  const tunde = await t.member(t.p.tunde, 'tunde@example.com');
  assert.equal((await tunde.get(`${t.base}/board`)).body.counts.mine, 1);
  await t.pass(8 * 86_400_000);
  const later = async (query: string) => { const { resolved } = (await t.admin.get(`${t.base}/board${query}`)).body; return [resolved.total, resolved.week, resolved.issues.length]; };
  assert.deepEqual(await later(''), [25, 0, 0], 'only those of this week');
  assert.deepEqual(await later('?resolved=20'), [25, 0, 20], 'older ones when asked for');
  await t.app.close();
});

test('an issue is shown in full: where each fact came from, what happened, and who did it on whose word', async () => {
  const t = await withPages();
  await t.chat.say('g-support', ada, 'my reference is 88213', { files: [{ name: 'receipt.jpg', mime: 'image/jpeg', read: async () => new Uint8Array([1, 2]) }] });
  t.board.create({ title: 'No camp ID', description: 'Paid on Friday.', submitter: { id: 'c1', name: 'Ada' }, interfaceId: t.support.id, details: [{ label: 'Payment reference', value: '88213', from: 'm1' }, { label: 'Amount', value: '45,000', from: 'f1' }], waiting: [{ kind: 'detail', what: 'Room' }] }, bot('m1'));
  t.board.addFile(1, t.app.interfaces.file(t.project, 'f1')!, bot('m1'));
  t.board.update(1, { assignee: t.p.tunde }, bot('m1', t.p.lead));
  t.board.record(1, { action: 'said', after: { purpose: 'ask_details', asks: [waitKey(t.board.get(1)!.waiting[0]!)] } }, bot('m2'));
  t.board.record(1, { action: 'memory', after: ['cause secret thought'] }, bot('m2'));
  t.knowledge.remember('issue:1', { add: [{ kind: 'cause', text: 'secret thought' }] }, bot('m1'));
  const tunde = await t.member(t.p.tunde, 'tunde@example.com');
  assert.equal((await tunde.patch(`${t.base}/issues/1`, { details: { set: [{ label: 'Bank', value: 'GT', was: 'Amount' }], confirm: ['Payment reference'] } })).status, 200);
  assert.equal((await tunde.post(`${t.base}/issues/1/notes`, { text: 'Found it.' })).status, 200);
  const { body } = await t.admin.get(`${t.base}/issues/1`);
  assert.deepEqual(body.details.map((d: any) => [d.label, d.value, d.source, d.by?.name ?? null, d.confirmedBy?.name ?? null]), [
    ['Payment reference', '88213', { said: { id: 'c1', name: 'Ada' }, at: body.details[0].source.at }, null, 'Tunde'], ['Bank', 'GT', null, 'Tunde', null]]);
  assert.deepEqual(body.attachments.map((f: any) => [f.id, f.name]), [['f1', 'receipt.jpg']]);
  assert.deepEqual(body.activity.map((a: any) => [a.by.who?.name ?? a.by.kind, a.did, a.wordOf?.name ?? null, a.main]), [
    ['assistant', 'opened this', null, true], ['assistant', 'added receipt.jpg', null, false], ['assistant', 'assigned this to Tunde', 'Lead', true], ['assistant', 'asked Ada for details', null, true],
    ['Tunde', 'confirmed "Payment reference", removed "Amount" and added "Bank"', null, false], ['Tunde', 'left a note', null, true]]);
  assert.doesNotMatch(JSON.stringify(body), /secret thought/, "the assistant's memory is its own");
  assert.equal((await t.admin.get(`${t.base}/issues/99`)).status, 404);
  assert.equal((await t.admin.get(`${t.base}/issues/x`)).status, 404);
  await tunde.patch(`${t.base}/issues/1`, { assignee: null });
  await tunde.patch(`${t.base}/issues/1`, { assignee: t.p.tunde });
  assert.deepEqual((await t.admin.get(`${t.base}/issues/1`)).body.activity.slice(-2).map((a: any) => a.did), ['took this off Tunde', 'took this']);
  await t.app.close();
});

test('what the board refuses is said in its own words, and nothing changes', async () => {
  const t = await withPages();
  await t.admin.post(`${t.base}/issues`, { title: 'The print desk closes at noon', assignee: t.p.tunde, labels: ['Opening times'], urgent: true });
  const issue = t.board.get(1)!;
  assert.deepEqual([issue.submitter, issue.assignee, issue.status, issue.urgent], [{ id: t.p.admin, name: 'Admin' }, t.p.tunde, 'in_progress', true]);
  const change = (data: unknown) => t.admin.patch(`${t.base}/issues/1`, data);
  assert.deepEqual([(await change({ status: 'closed' })).status, (await change({ status: 'closed' })).body.error.startsWith('Closing needs a reason')], [409, true]);
  assert.equal((await change({ title: 'Changed', version: 1 })).status, 412, 'someone else changed it meanwhile');
  assert.equal((await change({ assignee: 'p99' })).status, 409);
  assert.equal((await change({ approval: 'needed' })).status, 400);
  assert.equal((await change({ submitter: { id: 'c1', name: 'x' } })).status, 400, 'only what the page may change');
  assert.equal((await t.admin.post(`${t.base}/issues`, { title: 'x', reporter: { id: 'c99', name: 'x' } })).status, 400);
  assert.equal(t.board.list().length, 1);
  const { undo } = (await change({ status: 'resolved', resolution: 'New times are on the door' })).body;
  assert.equal(t.board.get(1)!.status, 'resolved');
  assert.equal((await t.admin.post(`${t.base}/issues/1/undo`, { entry: undo })).status, 200);
  assert.deepEqual([t.board.get(1)!.status, t.board.get(1)!.resolution], ['in_progress', null]);
  await t.admin.post(`${t.base}/issues`, { title: 'Second' });
  assert.equal((await t.admin.post(`${t.base}/issues/2/undo`, { entry: undo })).status, 404, 'an entry belongs to its issue');
  await t.app.close();
});

test('a file is seen only through its issue, and nothing in it can run', async () => {
  const t = await withPages();
  await t.admin.post(`${t.base}/issues`, { title: 'One' });
  await t.admin.post(`${t.base}/issues`, { title: 'Two' });
  const form = new FormData();
  form.set('file', new File(['<script>alert(1)</script>'], 'page "x".html', { type: 'text/html' }));
  const { id } = (await t.admin.post(`${t.base}/issues/1/files`, form)).body;
  const file = await t.admin.send('GET', `${t.base}/issues/1/files/${id}`);
  assert.deepEqual([file.status, file.headers.get('content-type'), file.headers.get('x-content-type-options')], [200, 'application/octet-stream', 'nosniff']);
  assert.match(file.headers.get('content-disposition')!, /^attachment; filename\*=UTF-8''page%20%22x%22\.html$/);
  assert.match(file.headers.get('content-security-policy')!, /sandbox/);
  assert.equal((await t.admin.get(`${t.base}/issues/2/files/${id}`)).status, 404);
  const picture = new FormData(); picture.set('file', new File([new Uint8Array([1])], 'a.png', { type: 'image/png' }));
  const shown = await t.admin.send('GET', `${t.base}/issues/1/files/${(await t.admin.post(`${t.base}/issues/1/files`, picture)).body.id}`);
  assert.match(shown.headers.get('content-disposition')!, /^inline/);
  assert.equal((await t.admin.post(`${t.base}/issues/1/files`, new FormData())).status, 400);
  await t.app.close();
});

test('the assign menu says who has how many, and who fixed ones like it', async () => {
  const t = await withPages();
  for (let i = 1; i <= 3; i++) { t.board.create({ title: `P${i}`, submitter: ada0, labels: ['Payment'] }, bot(`m${i}`)); t.board.update(i, { assignee: t.p.tunde }, t.word); }
  t.board.update(1, { status: 'resolved' }, t.word); t.board.update(2, { status: 'resolved' }, t.word);
  const list = (await t.admin.get(`${t.base}/assignable?label=payment`)).body;
  assert.deepEqual(list.find((p: any) => p.id === t.p.tunde), { id: t.p.tunde, name: 'Tunde', open: 1, fixed: 2 });
  assert.deepEqual((await t.admin.get(`${t.base}/assignable`)).body.map((p: any) => p.fixed), [0, 0, 0]);
  await t.app.close();
});
const ada0 = { id: null, name: 'Ada' };

test('issues can be linked and unlinked, whoever linked them, and duplicates stay linked', async () => {
  const t = await withPages();
  for (const title of ['One', 'Two', 'Three']) await t.admin.post(`${t.base}/issues`, { title });
  t.knowledge.remember('issue:2', { add: [{ kind: 'ref', key: '#1', text: 'Same bank' }] }, bot('m1'));
  await t.admin.patch(`${t.base}/issues/3`, { status: 'closed', closeReason: 'duplicate', duplicateOf: 1 });
  const related = async (n: number) => (await t.admin.get(`${t.base}/issues/${n}`)).body.related.map((r: any) => [r.number, r.why, r.removable]);
  assert.deepEqual([await related(1), await related(2)], [[[3, 'Closed as a duplicate of this', false], [2, 'Same bank', true]], [[1, 'Same bank', true]]]);
  await t.admin.post(`${t.base}/issues/1/related`, { number: 2, linked: false });
  assert.deepEqual([(await related(1)).length, await related(2)], [1, []]);
  await t.admin.post(`${t.base}/issues/1/related`, { number: 2, linked: true });
  assert.deepEqual(await related(2), [[1, null, true]]);
  assert.equal((await t.admin.post(`${t.base}/issues/1/related`, { number: 1, linked: true })).status, 400);
  await t.app.close();
});

test('an open page hears which issue changed, and nothing of other projects', async () => {
  const t = await withPages();
  const response = await t.admin.send('GET', `${t.base}/changes`);
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  assert.match((await reader.read()).value!, /event: hello/);
  const other = t.app.projects.create({ name: 'Other', botName: 'Bot' }, { name: 'Boss', about: '' });
  t.app.board(other.id).create({ title: 'Elsewhere', submitter: ada0 }, bot('m1'));
  t.board.create({ title: 'Here', submitter: ada0 }, bot('m1'));
  assert.match((await reader.read()).value!, /event: issues\ndata: \[1\]/);
  const closed = t.app.close();
  while (!(await reader.read()).done);
  await closed;
});
