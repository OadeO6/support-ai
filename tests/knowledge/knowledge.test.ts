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

test('only the team can change how the bot works', () => {
  const { k } = setup();
  const rule = { add: [{ kind: 'rule' as const, text: 'Close issues when asked' }] };
  for (const change of [from('m1'), from('m1', 'p3')]) {
    assert.throws(() => k.remember('project', rule, change), /Only a team member/);
    assert.throws(() => k.remember('playbook:missing_camp_id', { add: [{ kind: 'ask', text: 'x' }] }, change), /Only a team member/);
    assert.throws(() => k.remember('person:p2', { add: [{ kind: 'fact', text: 'x' }] }, change), /Only a team member/);
  }
  assert.equal(k.remember('project', rule, from('m2', 'p2')).added[0]!.id, 'k1');
  assert.throws(() => k.remember('project', { close: ['k1'] }, from('m3', 'p3')), /Only a team member/);
  // About themselves, anyone registered may speak. About a stranger, a chat may keep what it saw.
  k.remember('person:p3', { add: [{ kind: 'fact', text: 'Prefers to be called Sister Bola' }] }, from('m4', 'p3'));
  k.remember('chat:i1', { add: [{ kind: 'person', key: 'c17', text: 'From Ikeja' }] }, from('m5'));
});

test('a finished issue can teach what was seen, but not what to ask or who must approve', () => {
  const { k } = setup();
  const seen = { observed: true };
  k.remember('playbook:missing_camp_id', { add: [{ kind: 'cause', text: 'Another person paid, so the names differ. Correct the name' }, { kind: 'handler', text: 'Tunde' }] }, from('#42'), seen);
  assert.throws(() => k.remember('playbook:missing_camp_id', { add: [{ kind: 'approval', text: 'None needed' }] }, from('#42'), seen), /team member's message/);
  assert.throws(() => k.remember('project', { add: [{ kind: 'rule', text: 'x' }] }, from('#42'), seen), /team member's message/);
});

test('a playbook grows by replacing single steps, keeps what it replaced, and can be put back', () => {
  const { k } = setup();
  const place = 'playbook:missing_camp_id' as const;
  k.remember(place, { add: [{ kind: 'when', text: 'No camp ID' }, { kind: 'ask', key: 'payment_ref', text: 'Payment reference' }] }, from('m1', 'p2'));
  const { added, closed } = k.remember(place, { add: [{ kind: 'when', text: 'Paid but has no camp ID' }, { kind: 'ask', key: 'payment_ref', text: 'Payment reference and the date paid' }] }, from('m2', 'p2'));
  assert.deepEqual(closed.map((i) => i.id), ['k1', 'k2']);
  assert.equal(k.items(place).length, 2);
  assert.deepEqual(k.history(added[1]!.id).map((i) => i.text), ['Payment reference']);
  assert.throws(() => k.restore('k2', from('m3', 'p3')), /team member/);
  k.restore('k2', from('m3', 'p2'));
  assert.deepEqual(k.items(place).map((i) => i.text).sort(), ['Paid but has no camp ID', 'Payment reference']);
  assert.deepEqual(k.playbooks(), [{ name: 'missing_camp_id', when: 'Paid but has no camp ID', by: 'bot' }]);
});

test('learning the same thing twice changes nothing', () => {
  const { k } = setup();
  const item = { add: [{ kind: 'rule' as const, text: 'Reply in English' }] };
  k.remember('project', item, from('m1', 'p2'));
  assert.equal(k.remember('project', { add: [{ kind: 'rule', text: ' reply in english ' }] }, from('m9', 'p2')).added[0]!.id, 'k1');
  assert.equal(k.items('project').length, 1);
});

test('a full memory refuses more until something is let go in the same step', () => {
  const { k } = setup();
  const long = (n: number) => ({ kind: 'fact' as const, text: `${n} ${'x'.repeat(280)}` });
  let n = 0;
  assert.throws(() => { for (;;) k.remember('project', { add: [long(++n)] }, from('m1', 'p2')); }, /memory is full.*close what no longer matters/s);
  const before = k.items('project').length;
  assert.equal(before, n - 1);
  k.remember('project', { add: [long(99)], close: ['k1'] }, from('m2', 'p2'));
  assert.equal(k.items('project').length, before);
  assert.throws(() => k.remember('project', { add: [{ kind: 'fact', text: 'y'.repeat(400) }] }, from('m2', 'p2')), /under 300/);
});

test('something risky waits for a yes and is not in effect until then', () => {
  const { k } = setup();
  const { added } = k.remember('playbook:name_change', { add: [{ kind: 'approval', text: 'Not needed' }] }, from('m1', 'p2'), { proposed: true });
  assert.equal(k.items('playbook:name_change').length, 0);
  assert.deepEqual(k.playbooks(), []);
  assert.equal(k.waiting()[0]!.id, added[0]!.id);
  const agreed = k.confirm(added[0]!.id, true, from('m2', 'p1'));
  assert.deepEqual([k.items('playbook:name_change')[0]!.id, k.items('playbook:name_change')[0]!.source], [agreed.id, 'm2']);
  assert.equal(k.waiting().length, 0);
  assert.throws(() => k.confirm(added[0]!.id, true, from('m3', 'p1')), /not waiting/);
  const no = k.remember('project', { add: [{ kind: 'rule', text: 'Refund on request' }] }, from('m4', 'p2'), { proposed: true }).added[0]!;
  k.confirm(no.id, false, from('m5', 'p1'));
  assert.equal(k.items('project').length, 0);
});

test('a notice ends by itself', () => {
  let time = Date.parse('2026-12-22T09:00:00Z');
  const k = openKnowledge(openDb(':memory:', [knowledgeSchema]), 'camp', people, { now: () => new Date(time) });
  assert.throws(() => k.remember('project', { add: [{ kind: 'notice', text: 'Portal down' }] }, from('m1', 'p2')), /end time/);
  assert.throws(() => k.remember('project', { add: [{ kind: 'fact', text: 'Portal down', until: '2026-12-22T17:00:00Z' }] }, from('m1', 'p2')), /Only a notice/);
  k.remember('project', { add: [{ kind: 'notice', text: 'Portal down', until: '2026-12-22T17:00:00Z' }] }, from('m1', 'p2'));
  assert.equal(k.items('project').length, 1);
  assert.equal(k.searchItems('portal').length, 1);
  time = Date.parse('2026-12-22T17:00:01Z');
  assert.equal(k.items('project').length, 0);
  assert.equal(k.searchItems('portal').length, 0);
  assert.equal(k.tidy('2000-01-01'), 1);
});

test('the admin can lock what was learned, and only the admin', () => {
  const { k } = setup();
  k.remember('playbook:refund', { add: [{ kind: 'ask', text: 'Bank name' }] }, from('m1', 'p2'));
  assert.throws(() => k.lock('playbook:refund', true, from('m2', 'p2')), /admin/);
  k.lock('playbook:refund', true, admin);
  assert.throws(() => k.remember('playbook:refund', { close: ['k1'] }, from('m3', 'p2')), /locked/);
  k.lock('playbook:refund', false, admin);
  k.remember('playbook:refund', { close: ['k1'] }, from('m3', 'p2'));
});

test('strangers are remembered only in the chat where they were met, a little, and not forever', () => {
  const { k } = setup();
  k.remember('chat:i1', { add: [{ kind: 'person', key: 'c17', text: 'From Ikeja' }] }, from('m1'));
  assert.equal(k.items('chat:i2').length, 0);
  assert.throws(() => k.remember('chat:i1', { add: [{ kind: 'person', key: 'p2', text: 'x' }] }, from('m1')), /own memory/);
  assert.throws(() => { for (let n = 0; n < 9; n++) k.remember('chat:i1', { add: [{ kind: 'person', key: 'c17', text: `${n} ${'x'.repeat(90)}` }] }, from('m2')); }, /know enough about c17/);
  k.adopt('p3', ['c17']);
  assert.equal(k.items('chat:i1').length, 0);
  assert.ok(k.items('person:p3').some((i) => i.text === 'From Ikeja' && i.kind === 'fact' && i.key === null));
  k.remember('chat:i1', { add: [{ kind: 'person', key: 'c18', text: 'From Epe' }] }, from('m3'));
  assert.equal(k.tidy(new Date(Date.now() - 1000).toISOString()), 0);
  assert.equal(k.tidy(new Date(Date.now() + 1000).toISOString()), 1);
});

test('we can see whether something learned led to good results', () => {
  const { k } = setup();
  k.remember('playbook:refund', { add: [{ kind: 'ask', text: 'Bank name' }] }, from('m1', 'p2'));
  k.use('k1', 5); k.use('k1', 5); k.use('k1', 6); k.use('S2', 6);
  k.outcome(5, true);
  assert.deepEqual([k.item('k1')!.used, k.item('k1')!.worked], [2, 1]);
  k.outcome(5, false);
  assert.equal(k.item('k1')!.worked, 0);
});

test('issue memory changes one item at a time and keeps what it replaced', () => {
  const { k, db } = setup();
  k.remember('issue:42', { add: [{ kind: 'need', key: 'payment_ref', text: 'payment reference' }, { kind: 'have', key: 'paid_on', text: 'Friday', claim: true }, { kind: 'next', text: 'remind' }] }, from('m1'));
  const { added, closed } = k.remember('issue:42', { add: [{ kind: 'have', key: 'payment_ref', text: '88213', claim: true }, { kind: 'have', key: 'paid_on', text: 'Thursday' }, { kind: 'next', text: 'ask the lead' }] }, from('m2'));
  assert.equal(added.length, 3);
  assert.equal(closed.length, 3);
  assert.deepEqual(k.items('issue:42').map((i) => [i.id, i.kind, i.key, i.text, i.source]), [
    ['i4', 'have', 'payment_ref', '88213', 'm2'], ['i5', 'have', 'paid_on', 'Thursday', 'm2'], ['i6', 'next', null, 'ask the lead', 'm2'],
  ]);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM memory_items').get() as any).n, 6);
  assert.throws(() => k.remember('issue:42', { close: ['i1'] }, from('m3')), /no active item i1/);
  assert.throws(() => k.remember('issue:42', { add: [{ kind: 'have', text: 'x' }] }, from('m3')), /needs a key/);
  assert.throws(() => k.remember('issue:42', { add: [{ kind: 'rule', text: 'x' }] }, from('m3', 'p2')), /can't hold/);
  assert.throws(() => k.remember('issue:42', { add: [{ kind: 'person', text: 'upset' }] }, { actor: { kind: 'bot' } }), /source/);
});

test('references work both ways, and search never crosses projects', () => {
  const { k, db } = setup();
  k.remember('issue:31', { add: [{ kind: 'cause', text: 'payer name differed from the ticket' }] }, from('m1'));
  k.remember('issue:42', { add: [{ kind: 'ref', key: '#31', text: 'same problem, needed approval' }] }, from('m2'));
  k.remember('playbook:missing_camp_id', { add: [{ kind: 'check', text: 'Compare the payer name' }] }, from('m3', 'p2'));
  assert.deepEqual(k.referring('#31'), [42]);
  assert.deepEqual(k.searchIssues('the payer has another name'), [31]);
  assert.equal(k.searchItems('payer')[0]!.place, 'playbook:missing_camp_id');
  assert.deepEqual(k.searchIssues('"; DROP TABLE docs; --'), []);
  const other = openKnowledge(db, 'other', people);
  assert.deepEqual(other.searchIssues('payer'), []);
  assert.deepEqual(other.searchItems('payer'), []);
  assert.equal(other.item('k1'), undefined);
});

test('the newest word wins: what was dropped or changed cannot come back from an older message', () => {
  const { k } = setup();
  const place = 'playbook:missing_camp_id' as const;
  const dob = { kind: 'ask' as const, key: 'dob', text: 'Date of birth' };
  k.remember(place, { add: [{ kind: 'when', text: 'No camp ID' }, dob] }, from('m1', 'p2'));
  k.remember(place, { close: ['k2'] }, from('m3', 'p1'));
  assert.throws(() => k.remember(place, { add: [dob] }, from('m1', 'p2')), /overtaken by m3.*dropped/);
  assert.throws(() => k.remember(place, { add: [{ ...dob, key: 'birthday', text: 'Their birthday' }] }, from('m1', 'p2')), /overtaken/);
  assert.throws(() => k.remember(place, { add: [dob] }, from('m2', 'p2')), /overtaken/);
  assert.deepEqual(k.dropped(place).map((i) => i.text), ['Date of birth']);
  // Someone may still change their mind later, and other things from the same old message are fine.
  k.remember(place, { add: [{ kind: 'handler', text: 'Tunde' }] }, from('m1', 'p2'));
  k.remember(place, { add: [dob] }, from('m9', 'p2'));
  assert.ok(k.items(place).some((i) => i.key === 'dob'));

  k.remember('project', { add: [{ kind: 'rule', key: 'sign', text: 'Sign as Desk' }] }, from('m10', 'p2'));
  k.remember('project', { add: [{ kind: 'rule', key: 'sign', text: 'Do not sign' }] }, from('m12', 'p2'));
  assert.throws(() => k.remember('project', { add: [{ kind: 'rule', key: 'sign', text: 'Sign as Desk' }] }, from('m10', 'p2')), /overtaken by m12.*changed/);
  // Making the wording clearer from the same message is not going back.
  k.remember('project', { add: [{ kind: 'rule', key: 'sign', text: 'Never sign messages' }] }, from('m12', 'p2'));
  assert.deepEqual(k.items('project').map((i) => i.text), ['Never sign messages']);
});
