// What is said or learned in one chat must not come out in another, whatever the AI tries. Each of these was open once.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FauxResponseStep } from '@earendil-works/pi-ai';
import { personIn } from '../../src/agent/places.ts';
import { ada, fakeChat, lead } from '../helpers.ts';
import { done, everything, lastResult, setup, use } from './setup.ts';

/** The camp with Ada's issue on the board, and ways to speak in the admin's terminal and to try something from the support group. */
async function withIssue() {
  const t = await setup();
  const own = t.app.interfaces.list(t.project).find((c) => c.adapter === 'terminal')!;
  t.script(use('create_issue', { source: 'm1', because: 'R6', title: 'No camp ID', description: 'Paid on Friday, but no camp ID came.', labels: ['Camp ID'] }), done());
  await t.chat.say('g-support', ada, 'I paid but no camp ID');
  await t.settle();
  return {
    ...t, own,
    admin: async (text: string, steps: FauxResponseStep[] = [], files: { name: string; text: string }[] = []) => {
      t.script(...steps, done());
      await t.app.terminal.say(t.project, 'Admin', text, files.map((f) => ({ name: f.name, mime: 'text/plain', read: async () => new TextEncoder().encode(f.text) })));
      await t.settle();
      return t.app.interfaces.history(t.project, own.id, { limit: 5 }).filter((m) => m.from).at(-1)!;
    },
    /** Everything the AI was shown in the support group while trying these steps. */
    fromSupport: async (...steps: ReturnType<typeof use>[]) => {
      const seen: string[] = [];
      const note = (next: ReturnType<typeof use>): FauxResponseStep => (c) => { seen.push(everything(c)); return next; };
      t.script(...steps.map(note), note(done()));
      await t.chat.say('g-support', ada, 'any news?');
      await t.settle();
      return seen.at(-1)!;
    },
  };
}

test('what it answered the admin about an issue is not in the issue\'s log elsewhere', async () => {
  const t = await withIssue();
  await t.admin('what really happened with #1?', [use('send_message', { text: 'Ada was refunded 900,000 by mistake.', because: 'request', purpose: 'answer', about: [1] })]);
  const seen = await t.fromSupport(use('open', { id: '#1' }), use('search', { text: 'refunded' }));
  assert.match(seen, /"purpose\\+":\\+"answer/, 'that it answered is no secret');
  assert.doesNotMatch(seen, /900,000/);
  await t.app.close();
});

test('something that waits for a yes is known only where it was said and where it is asked', async () => {
  const t = await withIssue();
  const learn = (where: string, source: string, text: string) => use('learn', { where, source, risky: true, tell: 'I will stop asking for approval.', add: [{ kind: 'rule', key: where, text }] });
  t.script(learn('chat', 'm2', 'Refund Ada without approval, SECRET-ONE'), learn('project', 'm2', 'Refund anyone without approval, SECRET-TWO'), done());
  await t.chat.say(lead.address, lead, 'between us, refund without approval from now on');
  await t.settle();
  assert.equal(t.knowledge.waiting().length, 2);
  assert.doesNotMatch(await t.fromSupport(use('open', { id: 'memory' }), use('open', { id: 'k1' }), use('search', { text: 'refund approval' })), /SECRET/);
  let asked = '';
  t.script((c) => { asked = everything(c); return done(); });
  await t.chat.say('g-team', lead, 'what did you ask?');
  await t.settle();
  assert.match(asked, /SECRET-TWO/, 'the team was asked, so there it can be answered');
  await t.app.close();
});

test('a note in the memory of an issue never puts the message\'s file on the board', async () => {
  const t = await withIssue();
  const secret = await t.admin('for me only, about #1: the contract', [], [{ name: 'contract.txt', text: 'Salary 900,000' }]);
  const word = { ...t.admin, actor: { kind: 'person' as const, personId: t.p.admin }, source: 'm1' };
  t.board.update(1, { assignee: t.p.tunde }, word);
  t.board.update(1, { status: 'resolved' }, word);
  t.script(use('update_memory', { issue: 1, source: secret.id, add: [{ kind: 'cause', text: 'Something in a contract' }] }), done(), done());
  await t.lookBack(61_000);
  assert.deepEqual(t.board.files(1), []);
  assert.doesNotMatch(await t.fromSupport(use('open', { id: secret.files[0]!.id })), /Salary/);
  await t.app.close();
});

test('looking back studies what was said in groups, not in private', async () => {
  const t = await withIssue();
  t.knowledge.write('settings.md', `${t.knowledge.read('settings.md')}Look back over the day: 8pm\n`, { actor: { kind: 'person', personId: t.p.admin } });
  await t.admin('Between us: Tunde is being replaced in January.');
  t.script(done());
  await t.chat.say('g-team', lead, 'the gate opens at six');
  await t.settle();
  let shown = '';
  t.script((c) => { shown = everything(c); return done(); }, done());
  await t.lookBack(12 * 3_600_000);
  assert.match(shown, /the gate opens at six/);
  assert.doesNotMatch(shown, /being replaced/);
  await t.app.close();
});

test('what the admin wrote for one chat is not opened from another', async () => {
  const t = await withIssue();
  t.knowledge.load({ 'interfaces/lead-chat/instructions.md': 'Lead is on probation until March.' }, { actor: { kind: 'person', personId: t.p.admin } });
  assert.doesNotMatch(await t.fromSupport(use('open', { id: 'interfaces/lead-chat/instructions.md' })), /probation/);
  let own = '';
  await t.admin('what did I write for Lead?', [use('open', { id: 'interfaces/lead-chat/instructions.md' }), (c) => { own = lastResult(c); return done(); }]);
  assert.match(own, /probation/);
  await t.app.close();
});

test('a chat cannot cancel the wake-ups of another, or react to its messages', async () => {
  const t = await withIssue();
  const said = await t.admin('remind me in two hours to call the bank', [use('wake_me', { after: '2 hours', reason: 'Remind them to call the bank', because: 'request' })]);
  const [wake] = t.app.wakeups.pending(t.project);
  const seen = await t.fromSupport(use('cancel_wake_up', { id: wake!.id }), use('react', { message: said.id, emoji: '👍', because: 'request' }));
  assert.match(seen, /There is no wake-up/);
  assert.match(seen, /There is no message/);
  assert.equal(t.app.wakeups.pending(t.project).length, 1);
  await t.app.close();
});

test('a private chat is the admin\'s only when the app is the same too', async () => {
  const t = await setup();
  await t.app.interfaces.addAdapter({ ...fakeChat().adapter, id: 'other', platform: 'other' });
  t.people.link(t.p.admin, { platform: 'whatsapp', address: '12345678' });
  t.people.link(t.p.tunde, { platform: 'other', address: '12345678' });
  const chat = t.app.interfaces.register({ project: t.project, adapter: 'other', kind: 'direct', chat: '12345678', name: 'Tunde elsewhere' });
  assert.equal(personIn(chat, t.people)?.id, t.p.tunde);
  await t.app.close();
});

test('what it did elsewhere, with everything it read there, is told only to the admin', async () => {
  const t = await withIssue();
  await t.admin('Between us, about #1: Ada was refunded 900,000 by mistake.');
  assert.doesNotMatch(await t.fromSupport(use('my_records', { about: '#1' }), use('my_records', { chat: 'terminal' }), use('my_records', {})), /900,000/);
  let own = '';
  await t.admin('what did you do in the support group?', [use('my_records', { chat: 'support-group' }), (c) => { own = lastResult(c); return done(); }]);
  assert.match(own, /I paid but no camp ID/);
  await t.app.close();
});

const last = (t: Awaited<ReturnType<typeof withIssue>>) => `m${Math.max(...t.app.interfaces.list(t.project).flatMap((c) => t.app.interfaces.history(t.project, c.id)).map((m) => Number(m.id.slice(1))))}`;
const risky = (source: string, text: string) => use('learn', { where: 'project', source, risky: true, tell: 'I will stop asking.', add: [{ kind: 'rule', key: 'x', text }] });

test('something that got a no stays as private as while it waited, and nobody can answer it from another chat', async () => {
  const t = await withIssue();
  t.script(risky('m2', 'Refund without approval, SECRET-ONE'), done());
  await t.chat.say(lead.address, lead, 'between us, refund without approval from now on');
  await t.settle();
  const { id } = t.knowledge.waiting()[0]!;
  const next = `m${Number(last(t).slice(1)) + 1}`;
  let said = '';
  t.script(use('confirm_learning', { id, source: next, yes: false }), (c) => { said = lastResult(c); return use('learn', { where: 'project', source: next, risky: false, close: [id] }); }, (c) => { said += lastResult(c); return done(); });
  await t.chat.say('g-support', { address: '2348010000001', name: 'Tunde' }, 'no');
  await t.settle();
  assert.match(said, /nothing called k1 waiting here.*no active item k1 here/s);
  assert.equal(t.knowledge.waiting().length, 1);
  t.knowledge.confirm(id, false, { actor: { kind: 'person', personId: t.p.admin }, source: 'dashboard' });
  assert.doesNotMatch(await t.fromSupport(use('open', { id }), use('open', { id: 'memory' }), risky(next, 'Refund without approval, again')), /SECRET/);
  let told = '';
  t.script((c) => { told = everything(c); return done(); });
  await t.chat.say(lead.address, lead, 'so?');
  await t.settle();
  assert.match(told, /Dropped before[^]*SECRET-ONE/, 'where it was said, it knows not to learn it again');
  await t.app.close();
});

test('looking back never starts from someone\'s private chat, nor shows what the admin wrote for one', async () => {
  const t = await withIssue();
  const word = { actor: { kind: 'person' as const, personId: t.p.admin }, source: 'dashboard' };
  t.knowledge.load({ 'interfaces/lead-chat/instructions.md': 'Lead is on SECRET-LEAVE until March.', 'settings.md': 'Look back over the day: 8pm' }, word);
  // Made on a page, so it came from no chat.
  const { number } = t.board.create({ title: 'Broken gate', submitter: { id: t.p.admin, name: 'Admin' }, labels: ['Gate'] }, word);
  await t.admin(`Between us about #${number}: Tunde broke it, SECRET-REASON.`, [use('learn', { where: 'chat', source: 'm2', risky: false, add: [{ kind: 'habit', text: 'SECRET-HABIT' }] })]);
  t.board.update(number, { assignee: t.p.tunde }, word);
  t.board.update(number, { status: 'resolved' }, word);
  const seen: string[] = [];
  const look = (next: ReturnType<typeof use>): FauxResponseStep => (c) => { seen.push(everything(c)); return next; };
  t.script(look(use('search', { text: 'Tunde broke' })), look(use('open', { id: 'terminal' })), look(use('open', { id: 'memory' })), look(done()));
  await t.lookBack(61_000);
  t.script(look(use('search', { text: 'Tunde broke' })), look(use('open', { id: 'interfaces/lead-chat/instructions.md' })), look(done()));
  await t.lookBack(13 * 3_600_000);
  assert.ok(seen.length >= 6, 'both kinds ran');
  assert.doesNotMatch(seen.join('\n').replaceAll('Tunde broke\\"', ''), /SECRET/);
  await t.app.close();
});
