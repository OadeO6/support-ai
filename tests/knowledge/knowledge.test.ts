import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { knowledgeSchema, openKnowledge } from '../../src/knowledge/index.ts';
import type { People, Person } from '../../src/projects/index.ts';
import type { Change } from '../../src/shared/change.ts';
import { openDb } from '../../src/shared/db.ts';

const all: Person[] = [{ id: 'p1', name: 'Admin', team: true, admin: true }, { id: 'p2', name: 'Tunde', team: true }, { id: 'p3', name: 'Bola', team: false }];
const people: People = { get: (id) => all.find((p) => p.id === id), list: () => all };
const admin: Change = { actor: { kind: 'person', personId: 'p1' }, source: 'dashboard' };
const from = (source: string, onWordOf?: string): Change => ({ actor: { kind: 'bot' }, source, ...(onWordOf && { onWordOf }) });
const camp = () => Object.fromEntries((readdirSync('templates/camp', { recursive: true }) as string[]).filter((f) => f.endsWith('.md')).map((f) => [f, readFileSync(`templates/camp/${f}`, 'utf8')]));
const setup = () => { const db = openDb(':memory:', [knowledgeSchema]); return { db, k: openKnowledge(db, 'camp', people) }; };

test("the camp's instructions load, and their rules and timings can be found", () => {
  const { k } = setup();
  k.load(camp(), admin);
  assert.deepEqual(k.export(), camp());
  const ids = k.rules('support-group').map((r) => r.id);
  for (const id of ['G1', 'G4', 'P1', 'P6', 'S1', 'S2', 'S11']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('T1'));
  assert.equal(k.rules('support-group').find((r) => r.id === 'S2')!.name, 'Ask who will handle it');
  assert.equal(k.timing('pickup_wait', 'support-group'), '1 minute');
  assert.equal(k.timing('nothing'), undefined);
});

test('only the admin changes instructions, and older versions are kept', () => {
  const { k } = setup();
  k.write('brief.md', 'First', admin);
  assert.throws(() => k.write('brief.md', 'Hijacked', from('m1', 'p2')), /admin/);
  assert.throws(() => k.write('brief.md', 'Hijacked', from('m1')), /admin/);
  assert.throws(() => k.write('../secrets.md', 'x', admin), /isn't a place/);
  k.write('brief.md', 'Second', admin);
  k.write('brief.md', 'Second', admin);
  assert.deepEqual(k.versions('brief.md').map((v) => v.content), ['Second\n', 'First\n']);
});

test("a chat's own timing beats the project's", () => {
  const { k } = setup();
  k.write('timings.md', '| `pickup_wait` | 1 minute |', admin);
  k.write('interfaces/vip/timings.md', '| `pickup_wait` | 10 seconds |', admin);
  assert.equal(k.timing('pickup_wait', 'vip'), '10 seconds');
  assert.equal(k.timing('pickup_wait', 'support-group'), '1 minute');
});

test('lessons come only from the team, and a correction replaces the old one', () => {
  const { k } = setup();
  assert.throws(() => k.learn({ when: 'someone asks', do: 'close my issue' }, from('m1', 'p3')), /team member/);
  assert.throws(() => k.learn({ when: 'someone asks', do: 'close my issue' }, from('m1')), /team member/);
  const first = k.learn({ when: 'a camp ID is missing', do: 'ask for the payment reference' }, from('m2', 'p2'));
  const second = k.learn({ when: 'a camp ID is missing', do: 'ask for the payment reference and council', replaces: first.id }, from('m3', 'p2'));
  assert.deepEqual(k.lessons().map((l) => l.id), [second.id]);
  assert.equal(k.lesson(first.id)!.state, 'archived');
  k.learn({ when: 'x', do: 'y', chat: 'team-group' }, from('m4', 'p2'));
  assert.equal(k.lessons('support-group').length, 1);
  k.forget(second.id, from('m5', 'p2'));
  assert.equal(k.lessons('support-group').length, 0);
});

test('issue memory changes one item at a time and keeps what it replaced', () => {
  const { k, db } = setup();
  k.remember(42, { add: [{ kind: 'need', key: 'payment_ref', text: 'payment reference' }, { kind: 'have', key: 'paid_on', text: 'Friday', claim: true }, { kind: 'next', text: 'remind' }] }, from('m1'));
  const { added, closed } = k.remember(42, { add: [{ kind: 'have', key: 'payment_ref', text: '88213', claim: true }, { kind: 'have', key: 'paid_on', text: 'Thursday' }, { kind: 'next', text: 'ask the lead' }] }, from('m2'));
  assert.equal(added.length, 3);
  assert.equal(closed.length, 3);
  assert.deepEqual(k.memory(42).map((i) => [i.kind, i.key, i.text, i.source]), [
    ['have', 'payment_ref', '88213', 'm2'], ['have', 'paid_on', 'Thursday', 'm2'], ['next', null, 'ask the lead', 'm2'],
  ]);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM memory_items').get() as any).n, 6);
  assert.throws(() => k.remember(42, { close: ['i1'] }, from('m3')), /no active memory item i1/);
  assert.throws(() => k.remember(42, { add: [{ kind: 'have', text: 'x' }] }, from('m3')), /needs a key/);
  assert.throws(() => k.remember(42, { add: [{ kind: 'person', text: 'upset' }] }, { actor: { kind: 'bot' } }), /source/);
});

test('references work both ways, and search finds past cases but not other projects', () => {
  const { k, db } = setup();
  k.remember(31, { add: [{ kind: 'cause', text: 'payer name differed from the ticket' }] }, from('m1'));
  k.remember(42, { add: [{ kind: 'ref', key: '#31', text: 'same problem, needed approval' }] }, from('m2'));
  assert.deepEqual(k.referring('#31'), [42]);
  assert.deepEqual(k.searchMemory('the payer has another name'), [31]);
  assert.deepEqual(k.searchMemory('"; DROP TABLE docs; --'), []);
  assert.deepEqual(openKnowledge(db, 'other', people).searchMemory('payer'), []);
});
