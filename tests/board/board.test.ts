import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardSchema, openBoard, type BoardEvent } from '../../src/board/index.ts';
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
const ada = { id: 'c17', name: 'Ada' };
const missing = { title: 'Paid, no camp ID', type: 'missing_camp_id', submitter: ada };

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
  const second = board.create({ title: 'Change roommate', type: 'roommate', submitter: ada }, bot('m1'));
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
  const { number } = board.create({ ...missing, waitingFor: 'payment reference' }, bot('m1'));
  assert.throws(() => board.update(number, { status: 'resolved' }, bot('m2')), Refused);
  const done = board.update(number, { status: 'resolved', resolution: 'ID reissued' }, bot('m2', 'p2'));
  assert.equal(done.waitingFor, null);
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
  assert.equal(board.update(number, { approval: 'approved' }, bot('m3', 'p1')).approval, 'approved');
});

test('every change is logged with who, on whose word and what; nothing is logged for no change', () => {
  const { board, db } = setup();
  const { number } = board.create(missing, bot('m1'));
  board.update(number, { assignee: 'p2' }, bot('m2', 'p1'));
  board.update(number, { assignee: 'p2' }, bot('m3', 'p1'));
  const log = board.log(number);
  assert.deepEqual(log.map((e) => [e.action, e.field, e.before, e.after]), [
    ['opened', null, null, 'Paid, no camp ID'], ['changed', 'status', 'new', 'in_progress'], ['changed', 'assignee', null, 'p2'],
  ]);
  assert.deepEqual(log[2]!.change, { actor: { kind: 'bot' }, source: 'm2', onWordOf: 'p1' });
  assert.throws(() => db.prepare('DELETE FROM board_log').run(), /never deleted/);
  assert.throws(() => db.prepare("UPDATE board_log SET action = 'x'").run(), /never edited/);
});

test('a refused change leaves the issue, the log and listeners untouched', () => {
  const { board, events } = setup();
  const { number } = board.create(missing, bot('m1'));
  assert.throws(() => board.update(number, { title: 'New title', status: 'resolved' }, bot('m2')), Refused);
  assert.equal(board.get(number)!.title, 'Paid, no camp ID');
  assert.equal(board.log(number).length, 1);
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
  board.create({ title: '100% refund', type: 'refund', submitter: { id: 'c18', name: 'Bola' } }, bot('m2'));
  assert.equal(board.list({ text: '%' }).length, 1);
  assert.equal(board.list({ text: 'ada' }).length, 1);
  assert.equal(board.list({ text: '#2' })[0]!.type, 'refund');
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
  assert.deepEqual(board.log(number).map((e) => e.action), ['opened', 'note', 'file']);
});
