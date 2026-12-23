import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardSchema, openBoard, readable, waitKey, type BoardEvent } from '../../src/board/index.ts';
import type { People, Person } from '../../src/projects/api.ts';
import { Refused, type Change } from '../../src/shared/change.ts';
import { openDb } from '../../src/shared/db.ts';

const all: Person[] = [
  { id: 'p1', name: 'Lead', team: true },
  { id: 'p2', name: 'Tunde', team: true },
  { id: 'p3', name: 'Bola', team: false },
];
const people: People = { get: (id) => all.find((p) => p.id === id), list: () => all };
const bot = (source?: string, onWordOf?: string): Change => ({ actor: { kind: 'bot' }, ...(source && { source }), ...(onWordOf && { onWordOf }) });
const typed = (personId: string): Change => ({ actor: { kind: 'person', personId }, source: 'dashboard' });
const ada = { id: 'c17', name: 'Ada' };
const missing = { title: 'Paid, no camp ID', labels: ['Camp ID'], submitter: ada };

function setup() {
  const db = openDb(':memory:', [boardSchema]);
  const board = openBoard(db, 'camp', people);
  const events: BoardEvent[] = [];
  board.on((e) => events.push(e));
  return { db, board, events };
}

test('one message never opens the same issue twice, but one person can have two issues', () => {
  const { board, events } = setup();
  const first = board.create(missing, bot('m1'));
  assert.equal(board.create(missing, bot('m1')).number, first.number);
  assert.equal(events.length, 1);
  const second = board.create({ title: 'Change roommate', submitter: ada }, bot('m1'));
  assert.notEqual(second.number, first.number);
  assert.equal(board.list({ submitterId: 'c17' }).length, 2);
});

test('issues typed in on the dashboard are never merged by mistake', () => {
  const { board } = setup();
  const by: Change = { actor: { kind: 'person', personId: 'p1' }, source: 'dashboard' };
  assert.notEqual(board.create(missing, by).number, board.create(missing, by).number);
});

test('assigning needs a team member\'s word and moves the issue to in progress', () => {
  const { board } = setup();
  const { number } = board.create(missing, bot('m1'));
  assert.throws(() => board.update(number, { assignee: 'p2' }, bot('m2')), Refused);
  assert.throws(() => board.update(number, { assignee: 'p2' }, bot('m2', 'p3')), Refused);
  assert.throws(() => board.update(number, { assignee: 'p3' }, bot('m2', 'p1')), /not a team member/);
  const issue = board.update(number, { assignee: 'p2' }, bot('m2', 'p1'));
  assert.equal(issue.status, 'in_progress');
  assert.equal(board.update(number, { assignee: null }, bot('m3', 'p1')).status, 'new');
});

test('only the team resolves or closes; anyone can reopen', () => {
  const { board, events } = setup();
  const { number } = board.create({ ...missing, waiting: [{ kind: 'detail', what: 'Payment reference' }] }, bot('m1'));
  assert.throws(() => board.update(number, { status: 'resolved' }, bot('m2')), Refused);
  const done = board.update(number, { status: 'resolved', resolution: 'ID reissued' }, bot('m2', 'p2'));
  assert.deepEqual(done.waiting, []);
  const again = board.update(number, { status: 'new' }, bot('m3'));
  assert.equal(again.status, 'new');
  assert.equal(again.resolution, null);
  assert.ok(events.some((e) => e.type === 'issue.resolved') && events.some((e) => e.type === 'issue.reopened'));
});

test('closing needs a reason, and a duplicate must point at a real original', () => {
  const { board } = setup();
  const one = board.create(missing, bot('m1')).number;
  const two = board.create(missing, bot('m2')).number;
  const three = board.create(missing, bot('m3')).number;
  const lead = bot('m9', 'p1');
  assert.throws(() => board.update(two, { status: 'closed' }, lead), /reason/);
  assert.throws(() => board.update(two, { status: 'closed', closeReason: 'duplicate' }, lead), Refused);
  assert.throws(() => board.update(two, { status: 'closed', closeReason: 'duplicate', duplicateOf: two }, lead), /itself/);
  assert.throws(() => board.update(two, { status: 'closed', closeReason: 'duplicate', duplicateOf: 99 }, lead), /no issue #99/);
  board.update(two, { status: 'closed', closeReason: 'duplicate', duplicateOf: one }, lead);
  assert.throws(() => board.update(three, { status: 'closed', closeReason: 'duplicate', duplicateOf: two }, lead), /Use that one/);
});

test('the bot can add the approval tag but only the team can clear or approve it', () => {
  const { board } = setup();
  const { number } = board.create(missing, bot('m1'));
  board.update(number, { approval: 'needed' }, bot('m1'));
  assert.throws(() => board.update(number, { approval: 'none' }, bot('m2')), Refused);
  assert.throws(() => board.update(number, { approval: 'approved' }, bot('m2', 'p3')), Refused);
  assert.throws(() => board.update(number, { waiting: { end: ['Approval'] } }, bot('m2')), /Only a team member can clear or approve/);
  const done = board.update(number, { approval: 'approved' }, bot('m3', 'p1'));
  assert.deepEqual([done.approval, done.approvedBy, done.waiting], ['approved', 'p1', []]);
  // Needing another one later says nothing about the first.
  assert.deepEqual([board.update(number, { approval: 'needed' }, bot('m4', 'p1'))].map((i) => [i.approval, i.approvedBy]), [['needed', null]]);
});

test('every change is logged with who, on whose word and what; nothing is logged for no change', () => {
  const { board, db } = setup();
  const { number } = board.create(missing, bot('m1'));
  board.update(number, { assignee: 'p2' }, bot('m2', 'p1'));
  board.update(number, { assignee: 'p2' }, bot('m3', 'p1'));
  const log = board.log(number);
  assert.deepEqual(log.map((e) => [e.action, e.field, e.before, e.after]), [
    ['opened', null, null, 'Paid, no camp ID'], ['opened', 'labels', null, ['Camp ID']], ['changed', 'status', 'new', 'in_progress'], ['changed', 'assignee', null, 'p2'],
  ]);
  assert.deepEqual(log[3]!.change, { actor: { kind: 'bot' }, source: 'm2', onWordOf: 'p1' });
  assert.throws(() => db.prepare('DELETE FROM board_log').run(), /never deleted/);
  assert.throws(() => db.prepare("UPDATE board_log SET action = 'x'").run(), /never edited/);
});

test('a refused change leaves the issue, the log and listeners untouched', () => {
  const { board, events } = setup();
  const { number } = board.create(missing, bot('m1'));
  const before = board.log(number).length;
  assert.throws(() => board.update(number, { title: 'New title', status: 'resolved' }, bot('m2')), Refused);
  assert.equal(board.get(number)!.title, 'Paid, no camp ID');
  assert.equal(board.log(number).length, before);
  assert.equal(events.length, 1);
});

test('a change based on an old version is refused', () => {
  const { board } = setup();
  const issue = board.create(missing, bot('m1'));
  board.update(issue.number, { urgent: true }, bot('m2'), issue.version);
  assert.throws(() => board.update(issue.number, { title: 'Other' }, bot('m3'), issue.version), /Read it again/);
});

test('undo reverses the whole change, unless part of it has changed since', () => {
  const { board } = setup();
  const { number } = board.create(missing, bot('m1'));
  board.update(number, { assignee: 'p2' }, bot('m2', 'p1'));
  const entry = board.log(number).at(-1)!;
  assert.throws(() => board.undo(entry.id, bot('m3', 'p3')), Refused);
  const undone = board.undo(entry.id, bot('m3', 'p1'));
  assert.equal(undone.assignee, null);
  assert.equal(undone.status, 'new');
  assert.throws(() => board.undo(entry.id, bot('m4', 'p1')), /changed again/);
  assert.throws(() => board.undo(board.log(number)[0]!.id, bot('m4', 'p1')), Refused);
});

test('projects cannot see or change each other', () => {
  const { board, db } = setup();
  const other = openBoard(db, 'other', people);
  const { number } = board.create(missing, bot('m1'));
  assert.equal(other.get(number), undefined);
  assert.equal(other.list().length, 0);
  assert.throws(() => other.update(number, { urgent: true }, bot('m1')), Refused);
  assert.throws(() => other.undo(board.log(number)[0]!.id, bot('m2', 'p1')), Refused);
  assert.equal(other.create(missing, bot('m1')).number, 1);
});

test('search treats what people type as plain text', () => {
  const { board } = setup();
  board.create(missing, bot('m1'));
  board.create({ title: '100% refund', labels: ['refund'], submitter: { id: 'c18', name: 'Bola' } }, bot('m2'));
  assert.equal(board.list({ text: '%' }).length, 1);
  assert.equal(board.list({ text: 'ada' }).length, 1);
  assert.deepEqual(board.list({ text: '#2' })[0]!.labels, ['Refund']);
  assert.equal(board.list({ status: [] }).length, 0);
});

test('notes and files are kept with the issue, and only the team adds notes', () => {
  const { board } = setup();
  const { number } = board.create(missing, bot('m1'));
  assert.throws(() => board.addNote(number, 'hello', bot('m2')), Refused);
  assert.equal(board.addNote(number, 'Call her council', bot('m2', 'p1')).by, 'p1');
  board.addFile(number, { id: 'f1', name: 'receipt.jpg', mime: 'image/jpeg' }, bot('m1'));
  board.addFile(number, { id: 'f1', name: 'receipt.jpg', mime: 'image/jpeg' }, bot('m1'));
  assert.equal(board.files(number).length, 1);
  board.describeFile(number, 'f1', 'Receipt, 11 June', bot('m1'));
  board.describeFile(number, 'f1', 'Receipt, 12 June', typed('p2'));
  assert.throws(() => board.describeFile(number, 'f1', 'Receipt, 11 June', bot('m1')), /Tunde already described/);
  assert.deepEqual(board.files(number).map((f) => [f.summary, f.summaryBy]), [['Receipt, 12 June', 'p2']]);
  assert.deepEqual(board.log(number).map((e) => e.action).filter((a) => a !== 'opened'), ['note', 'file', 'file', 'file']);
});

test('an issue holds whatever this business talks about, and works with nothing but a title', () => {
  const { board } = setup();
  const parcel = board.create({ title: 'Parcel marked delivered, not received', description: 'The app says it was handed over at 2pm. Nobody was home.', labels: ['Lost parcel'], submitter: ada,
    details: [{ label: 'Tracking number', value: 'QL-5521', from: 'm1' }, { label: 'Left with a neighbour', value: 'Not at No. 12' }], waiting: [{ kind: 'other', what: "The driver's answer", who: 'Quickline' }] }, bot('m1'));
  assert.deepEqual(parcel.details.map((d) => [d.label, d.value, d.from, d.by, d.confirmedBy]), [['Tracking number', 'QL-5521', 'm1', null, null], ['Left with a neighbour', 'Not at No. 12', null, null, null]]);
  assert.deepEqual(parcel.waiting.map((w) => [w.kind, w.what, w.who, w.asked]), [['other', "The driver's answer", 'Quickline', 0]]);
  const bare = board.create({ title: 'The lift is stuck', submitter: ada }, bot('m2'));
  assert.deepEqual([bare.description, bare.details, bare.labels, bare.waiting], [[], [], [], []]);
  for (const [text, found] of [['ql-5521', 1], ['tracking', 1], ['handed over', 1], ['driver', 1], ['lost parcel', 1], ['confirmedBy', 0], ['kind', 0]] as const) assert.equal(board.list({ text }).length, found, text);
});

test('names are written one way: the way the project already does', () => {
  const { board } = setup();
  board.create({ title: 'One', labels: ['Lost parcel'], submitter: ada, details: [{ label: 'Tracking number', value: '1' }] }, bot('m1'));
  const two = board.create({ title: 'Two', labels: ['lost_parcel', 'Lost Parcel', 'fragile_goods'], submitter: ada, details: [{ label: 'tracking number', value: '2' }] }, bot('m2'));
  assert.deepEqual([two.labels, two.details[0]!.label], [['Lost parcel', 'Fragile goods'], 'Tracking number']);
  assert.deepEqual(board.labels(), [{ label: 'Lost parcel', issues: 2 }, { label: 'Fragile goods', issues: 1 }]);
  assert.deepEqual(board.detailLabels(), [{ label: 'Tracking number', issues: 2 }]);
  assert.equal(board.list({ label: 'lost_parcel' }).length, 2);
  assert.throws(() => board.update(1, { labels: ['one two three four five six seven eight nine'] }, bot('m3')), /too long for a label/);
});

test('a missing detail is one thing: awaited until it is given, and then known', () => {
  const { board } = setup();
  const { number } = board.create({ ...missing, waiting: [{ kind: 'detail', what: 'Payment reference' }, { kind: 'detail', what: 'Room' }] }, bot('m1'));
  board.record(number, { action: 'said', after: { asks: [waitKey(board.get(number)!.waiting[0]!)], purpose: 'ask_details' } }, bot('m2'));
  assert.deepEqual(board.get(number)!.waiting.map((w) => [w.what, w.asked, w.lastAsked !== null]), [['Payment reference', 1, true], ['Room', 0, false]], 'only what was asked for counts');
  const given = board.update(number, { details: { set: [{ label: 'payment_reference', value: '88213', from: 'm3' }] }, waiting: { end: ['Payment reference'] } }, bot('m3'));
  assert.deepEqual([given.waiting.map((w) => w.what), given.details.map((d) => d.value)], [['Room'], ['88213']]);
  assert.throws(() => board.update(number, { waiting: { add: [{ kind: 'detail', what: 'Payment reference' }] } }, bot('m4')), /already known: "88213"/);
  assert.throws(() => board.update(number, { waiting: { end: ['Amount'] } }, bot('m4')), /isn't waiting for "Amount"/);
  // The log and undo treat each one by itself.
  const entries = board.log(number).filter((e) => e.action === 'changed');
  assert.deepEqual(entries.map((e) => e.field).sort(), ['detail:Payment reference', 'waiting:Payment reference']);
  board.update(number, { details: { set: [{ label: 'Amount', value: '45,000' }] } }, bot('m5'));
  const back = board.undo(entries[0]!.id, typed('p2'));
  assert.deepEqual([back.waiting.map((w) => w.what).sort(), back.details.map((d) => d.label)], [['Payment reference', 'Room'], ['Amount']]);
});

test("the bot doesn't overwrite what a person set, unless the team says so, and only the team confirms", () => {
  const { board } = setup();
  const { number } = board.create({ ...missing, details: [{ label: 'Amount', value: '45,000', from: 'm1' }] }, bot('m1'));
  assert.throws(() => board.update(number, { details: { confirm: ['amount'] } }, bot('m2')), /Only a team member can confirm/);
  assert.equal(board.update(number, { details: { confirm: ['amount'] } }, typed('p2')).details[0]!.confirmedBy, 'p2');
  assert.equal(board.update(number, { details: { set: [{ label: 'Amount', value: '45,000' }] } }, bot('m3')).details[0]!.confirmedBy, 'p2', 'saying it again changes nothing');
  assert.throws(() => board.update(number, { details: { set: [{ label: 'Amount', value: '54,000' }] } }, bot('m3')), /Tunde confirmed "Amount" as "45,000"/);
  assert.throws(() => board.update(number, { details: { remove: ['Amount'] } }, bot('m3')), /Tunde confirmed "Amount"/);
  assert.equal(board.update(number, { details: { set: [{ label: 'Amount', value: '54,000' }] } }, bot('m3', 'p1')).details[0]!.confirmedBy, null, 'a new value has not been confirmed');
  board.update(number, { details: { set: [{ label: 'Amount', value: '50,000' }] } }, typed('p2'));
  assert.throws(() => board.update(number, { details: { set: [{ label: 'Amount', value: '45,000' }] } }, bot('m4')), /Tunde set "Amount" as "50,000"/);
  board.update(number, { details: { set: [{ label: 'Amount', value: '50,000', team: true }] } }, typed('p2'));
  assert.throws(() => board.update(number, { details: { set: [{ label: 'Amount', value: '50,000', team: false }] } }, bot('m4')), /only for the team/);
  assert.throws(() => board.update(number, { details: { remove: ['Amount'] } }, bot('m4')), /Only the team can remove it/);
  const told = board.update(number, { details: { set: [{ label: 'Amount', value: '45,000', from: 'm5' }] } }, bot('m5', 'p1'));
  assert.deepEqual([told.details[0]!.value, told.details[0]!.by], ['45,000', null]);
});

test("the description stays true: the bot rewrites its own words, and adds to a person's without touching them", () => {
  const { board } = setup();
  const { number } = board.create({ ...missing, description: 'Paid on Friday.\n\nNo ID came.' }, bot('m1'));
  board.update(number, { description: 'Paid on Thursday.\n\nNo ID came.' }, bot('m2'));
  board.update(number, { description: 'Paid on Thursday.\n\nNo ID came, and they travel on Saturday.' }, typed('p2'));
  assert.deepEqual(board.get(number)!.description.map((w) => w.by), [null, 'p2']);
  assert.throws(() => board.update(number, { description: 'Paid on Thursday. They travel on Sunday.' }, bot('m3')), /Tunde wrote this in the description, so keep it word for word.*travel on Saturday/);
  const added = board.update(number, { description: 'Paid on Thursday, twice.\n\nNo ID came, and they travel on Saturday.\n\nThe ID was sent to the wrong address.' }, bot('m3'));
  assert.deepEqual(added.description.map((w) => w.by), [null, 'p2', null]);

  // A list of people is ticked by anyone, whoever wrote it.
  const list = board.create({ title: 'Three without IDs', description: 'From Epe.\n\n- [ ] Musa Bello\n- [ ] Joy Eze', submitter: ada }, bot('m5')).number;
  board.update(list, { description: 'From Epe.\n\n- [ ] Musa Bello\n- [ ] Joy Eze\n- [ ] Ali Musa' }, typed('p2'));
  const ticked = board.update(list, { description: 'From Epe.\n\n- [x] Musa Bello\n- [ ] Joy Eze\n- [x] Ali Musa' }, bot('m6'));
  assert.equal(readable(ticked.description), 'From Epe.\n\n- [x] Musa Bello\n- [ ] Joy Eze\n- [x] Ali Musa');
  assert.deepEqual(ticked.description.map((w) => w.by), [null, null, null, 'p2']);
});

test('issues from before details existed keep everything they had', () => {
  const [first, ...later] = boardSchema.steps;
  const db = openDb(':memory:', [{ module: 'board', steps: [first!] }]);
  db.prepare(`INSERT INTO board_issues VALUES ('camp', 1, 'No IDs', 'missing_camp_id', 'c17', 'Ada', '[{"name":"Musa","sorted":true},{"name":"Joy","sorted":false}]', 'new', NULL, NULL, NULL, '[]', 'needed', 'payment reference', 1, NULL, 'i1', 'm1', NULL, 3, '2026-12-22T09:00:00Z', '2026-12-22T10:00:00Z')`).run();
  for (const step of later) db.exec(step);
  const issue = openBoard(db, 'camp', people).get(1)!;
  assert.equal(readable(issue.description), '- [x] Musa\n- [ ] Joy');
  assert.deepEqual([issue.labels, issue.waiting.map((w) => w.what), issue.approval, issue.urgent, issue.version], [['missing_camp_id'], ['payment reference', 'Approval'], 'needed', true, 3]);
  assert.equal(openBoard(db, 'camp', people).update(1, { title: 'Two without IDs' }, bot('m2')).title, 'Two without IDs');
});

test('an approval stays one whatever it is called, names who must give it, and only the team ends it', () => {
  const { board } = setup();
  const one = board.create({ title: 'Refund', submitter: ada, approval: 'needed', waiting: [{ kind: 'other', what: 'Approval', who: 'Pastor Ojo' }] }, bot('m1'));
  assert.deepEqual([one.approval, one.waiting.map((w) => [w.kind, w.who])], ['needed', [['approval', 'Pastor Ojo']]]);
  assert.equal(board.create({ title: 'Another', submitter: ada, waiting: [{ kind: 'detail', what: 'approval' }] }, bot('m2')).approval, 'needed');
  for (const patch of [{ waiting: { end: ['Approval'] } }, { waiting: { approved: ['Approval'] } }, { approval: 'none' as const }]) assert.throws(() => board.update(one.number, patch, bot('m3')), /Only a team member/);
  // An outsider can add who else must agree, but can't put themselves in someone's place.
  const two = board.update(one.number, { waiting: { add: [{ kind: 'approval', what: 'Approval', who: 'c17' }] } }, bot('m4'));
  assert.deepEqual(two.waiting.map((w) => w.who), ['Pastor Ojo', 'c17']);
  assert.throws(() => board.update(one.number, { waiting: { approved: ['Approval'] } }, typed('p1')), /Say which/);
  const half = board.update(one.number, { waiting: { approved: ['Approval, from c17'] } }, typed('p1'));
  assert.deepEqual([half.approval, half.waiting.map((w) => w.who)], ['needed', ['Pastor Ojo']]);
  const done = board.update(one.number, { waiting: { approved: ['Approval'] } }, typed('p1'));
  assert.deepEqual([done.approval, done.approvedBy], ['approved', 'p1']);
  // Learning who must approve is not a second approval.
  const plain = board.create({ title: 'Third', submitter: ada, approval: 'needed' }, bot('m5')).number;
  assert.deepEqual(board.update(plain, { waiting: { add: [{ kind: 'approval', what: 'Approval', who: 'p1' }] } }, bot('m6')).waiting.map((w) => w.who), ['p1']);
});

test('the same words awaited from two people are two things, and only the team says that something other than a detail has come', () => {
  const { board } = setup();
  const { number } = board.create({ title: 'Transfer missing', submitter: ada, waiting: [{ kind: 'other', what: 'A look at the account', who: 'p1' }, { kind: 'other', what: 'A look at the account', who: 'the bank' }] }, bot('m1'));
  assert.equal(board.get(number)!.waiting.length, 2);
  assert.throws(() => board.update(number, { waiting: { end: ['A look at the account, from the bank'] } }, bot('m2')), /Only a team member can say/);
  assert.deepEqual(board.update(number, { waiting: { end: ['A look at the account, from the bank'] } }, bot('m3', 'p1')).waiting.map((w) => w.who), ['p1']);
});

test('things with different names are never merged', () => {
  const { board } = setup();
  const issue = board.create({ title: 'Two prices', labels: ['C++', 'C#'], submitter: ada, details: [{ label: 'Amount (₦)', value: '15000' }, { label: 'Amount ($)', value: '10' }] }, bot('m1'));
  assert.deepEqual([issue.labels, issue.details.map((d) => d.value)], [['C++', 'C#'], ['15000', '10']]);
});

test('two problems of the same kind in one message are two issues, once the bot says so', () => {
  const { board } = setup();
  const first = board.create(missing, bot('m1'));
  assert.equal(board.already({ ...missing, title: 'His brother has none either' }, bot('m1'))?.number, first.number);
  assert.equal(board.create({ ...missing, title: 'His brother has none either', separate: true }, bot('m1')).number, 2);
  assert.equal(board.already(missing, bot('m2')), undefined);
});

test('closing a duplicate gives what only it knew to the original, and undo takes that back', () => {
  const { board, events } = setup();
  const original = board.create({ ...missing, details: [{ label: 'Amount', value: '45,000' }], waiting: [{ kind: 'detail', what: 'Room' }, { kind: 'detail', what: 'Age' }] }, bot('m1')).number;
  const second = board.create({ ...missing, details: [{ label: 'Amount', value: '54,000' }, { label: 'Room', value: 'B4', from: 'm2' }] }, bot('m2')).number;
  board.addFile(second, { id: 'f1', name: 'receipt.jpg', mime: 'image/jpeg' }, bot('m2'));
  board.update(second, { status: 'closed', closeReason: 'duplicate', duplicateOf: original }, typed('p1'));
  const now = board.get(original)!;
  assert.deepEqual([now.details.map((d) => [d.label, d.value]), now.waiting.map((w) => w.what)], [[['Amount', '45,000'], ['Room', 'B4']], ['Age']]);
  assert.deepEqual([board.files(original).map((f) => f.id), board.duplicatesOf(original), [...board.fileCounts()]], [['f1'], [second], [[original, 1], [second, 1]]]);
  assert.ok(events.some((e) => e.type === 'issue.changed' && e.issue.number === original && e.before.details.length === 1));
  board.undo(board.log(second).at(-1)!.id, typed('p1'));
  assert.deepEqual([board.get(second)!.status, board.get(original)!.details.length, board.get(original)!.waiting.length], ['new', 1, 2]);
});

test('undo never leaves an issue in a state it could not have been in', () => {
  const { board } = setup();
  const { number } = board.create({ ...missing, details: [{ label: 'Room', value: 'B4' }], approval: 'needed' }, bot('m1'));
  const last = () => board.log(number).at(-1)!.id;
  board.update(number, { details: { remove: ['Room'] } }, typed('p1'));
  const removed = last();
  board.update(number, { waiting: { add: [{ kind: 'detail', what: 'Room' }] } }, typed('p1'));
  const back = board.undo(removed, typed('p1'));
  assert.deepEqual([back.details.map((d) => d.label), back.waiting.map((w) => w.kind)], [['Room'], ['approval']], 'known, so no longer awaited');
  board.update(number, { waiting: { approved: ['Approval'] } }, typed('p1'));
  const approved = last();
  board.update(number, { status: 'resolved' }, typed('p1'));
  const undone = board.undo(approved, typed('p1'));
  assert.deepEqual([undone.status, undone.approval, undone.waiting], ['resolved', 'none', []], 'a resolved issue waits for nothing');
});

test('a description keeps its shape: nested lists, wrapped lines and code', () => {
  const { board } = setup();
  const text = 'For eight people:\n\n- [ ] Musa\n  - [ ] his bag\n  he comes late\n- [ ] Joy\n\n```\nline one\n\n    line two\n```';
  const issue = board.create({ title: 'List', submitter: ada, description: text }, bot('m1'));
  assert.equal(readable(issue.description), text);
  assert.equal(readable(board.update(issue.number, { description: `${text}\n\nMore.` }, typed('p1')).description), `${text}\n\nMore.`);
});
