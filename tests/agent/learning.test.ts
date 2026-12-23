import { createModels, fauxProvider, type TranscriptContext } from '@earendil-works/pi-ai';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { NewItem } from '../../src/knowledge/index.ts';
import { openApp } from '../../src/app.ts';
import { ada, bola, fakeChat, lead, tunde } from '../helpers.ts';
import { done, everything, fail, lastResult, newest, setup, use } from './setup.ts';

const BOOK = 'playbook:missing_camp_id' as const;
const HOUR = 3_600_000;
const report = (source: string) => use('create_issue', { source, because: 'R6', title: 'Paid, no camp ID', description: 'Paid on Friday, but no camp ID came.', labels: ['Missing camp ID'] });
/** Every playbook starts with what it covers. */
const when = { kind: 'when', text: 'Paid but no camp ID' };
const learn = (source: string, add: NewItem[], more: Record<string, unknown> = {}) => use('learn', { where: BOOK, source, add: [...(add.some((i) => i.kind === 'rule') ? [] : [when]), ...add] as any, risky: false, tell: 'I will do it that way.', ...more } as any);
const isLookBack = (c: TranscriptContext) => everything(c).includes('looking back over your team');
const toolsOf = (c: TranscriptContext) => c.messages.flatMap((m) => (m.role === 'system' ? (m.toolsAdded ?? []).map((t) => t.name) : []));

test('what it learns is told to the team by code, and a reply to that message leads back to it', async () => {
  const t = await setup();
  t.script(learn('m1', [{ kind: 'ask', key: 'payment_ref', text: 'Payment reference' }], { tell: 'For missing camp IDs, I will ask for the payment reference.' }), done());
  await t.chat.say(lead.address, lead, 'always ask for the payment reference on missing IDs');
  await t.settle();
  assert.deepEqual(t.inTeam(), ["I've learned something: For missing camp IDs, I will ask for the payment reference. Tell me if that's wrong."]);
  let seen = '';
  t.script((c) => { seen = newest(c); return learn('m3', [{ kind: 'ask', key: 'payment_ref', text: 'Payment reference and bank' }]); }, done());
  await t.chat.say('g-team', tunde, 'not only that, the bank too', { replyTo: t.chat.sent[0]!.id });
  await t.settle();
  assert.match(seen, /\[m2 about k1 /);
  assert.deepEqual(t.knowledge.items(BOOK).filter((i) => i.kind !== 'when').map((i) => i.text), ['Payment reference and bank']);
  await t.app.close();
});

test('learning that changes its work must say what it will do, and nothing is announced for private notes', async () => {
  const t = await setup();
  let refused = '';
  t.script(learn('m1', [{ kind: 'ask', text: 'Email' }], { tell: undefined }), (c) => { refused = lastResult(c); return use('learn', { where: `person:${t.p.tunde}`, source: 'm1', add: [{ kind: 'habit', text: 'Wants everything in one message' }], risky: false }); }, done());
  await t.chat.say('g-team', tunde, 'when you tag me give me everything in one message');
  await t.settle();
  assert.match(refused, /add \\"tell\\"/);
  assert.equal(t.knowledge.items(`person:${t.p.tunde}`).length, 1);
  assert.deepEqual(t.inTeam(), []);
  await t.app.close();
});

test('something risky needs the admin, even if the AI calls it safe, and does nothing until then', async () => {
  const t = await setup();
  const said: string[] = [];
  const keep = (c: TranscriptContext) => said.push(lastResult(c));
  t.script(learn('m1', [{ kind: 'approval', text: "Name changes don't need the leader's approval" }], { where: 'playbook:name_change' }),
    (c) => { keep(c); return use('create_issue', { source: 'm1', because: 'k2', title: 'x', description: 'y' }); }, (c) => { keep(c); return done(); });
  await t.chat.say('g-team', tunde, 'from now on we dont need leader approval for name changes');
  await t.settle();
  assert.match(said[0]!, /NOT in effect.*needs a yes from Admin/);
  assert.match(said[1]!, /waiting for a yes/);
  assert.ok(!t.knowledge.items('playbook:name_change').some((i) => i.kind === 'approval'));
  // Code asks for the yes, so it can't be forgotten.
  assert.deepEqual(t.inTeam(), ["Admin Tunde said: \"from now on we dont need leader approval for name changes\". I will do it that way. Is that right for every case from now on?"]);

  let seen = '';
  t.script((c) => { seen = newest(c); return use('confirm_learning', { id: 'k2', source: 'm3', yes: true }); }, (c) => { keep(c); return done(); });
  await t.chat.say('g-team', lead, 'yes go ahead');
  await t.settle();
  assert.match(seen, /waiting_for_a_yes.*Not in effect/s);
  assert.match(said[2]!, /Only the admin/);
  assert.ok(!t.knowledge.items('playbook:name_change').some((i) => i.kind === 'approval'));

  t.people.link(t.p.admin, { platform: 'whatsapp', address: '2348010000099' });
  t.script(use('confirm_learning', { id: 'k2', source: 'm4', yes: true }), done());
  await t.chat.say('g-team', { address: '2348010000099', name: 'Admin' }, 'yes, for everyone');
  await t.settle();
  assert.deepEqual(t.knowledge.items('playbook:name_change').filter((i) => i.kind === 'approval').map((i) => i.source), ['m4']);
  await t.app.close();
});

test('the instructions can name others who may agree to risky learning', async () => {
  const t = await setup();
  t.knowledge.write('settings.md', `${t.knowledge.read('settings.md')}May agree to risky learning: Lead`, t.admin);
  t.script(learn('m1', [{ kind: 'approval', text: 'Not needed when a delegate changes their own name' }], { where: 'playbook:name_change', risky: true }), done());
  await t.chat.say('g-team', lead, 'no approval needed for own name changes, always');
  await t.settle();
  assert.ok(t.knowledge.items('playbook:name_change').some((i) => i.kind === 'approval'));
  await t.app.close();
});

test('each memory is shown only where it belongs', async () => {
  const t = await setup();
  const src = { actor: { kind: 'bot' as const }, source: 'm1', onWordOf: t.p.lead };
  const put = (place: Parameters<typeof t.knowledge.remember>[0], item: NewItem) => t.knowledge.remember(place, { add: [item] }, src);
  put('project', { kind: 'fact', text: 'PROJECT-FACT' });
  put(`chat:${t.support.id}`, { kind: 'habit', text: 'SUPPORT-HABIT' });
  put(`chat:${t.team.id}`, { kind: 'habit', text: 'TEAM-HABIT' });
  put(`person:${t.p.tunde}`, { kind: 'habit', text: 'TUNDE-HABIT' });
  let seen = '';
  const look = (c: TranscriptContext) => { seen = everything(c); return done(); };

  t.script(look);
  await t.chat.say('g-support', ada, 'hello');
  await t.settle();
  assert.ok(seen.includes('PROJECT-FACT') && seen.includes('SUPPORT-HABIT'));
  assert.ok(!seen.includes('TEAM-HABIT') && !seen.includes('TUNDE-HABIT'));
  t.knowledge.remember(`chat:${t.support.id}`, { add: [{ kind: 'person', key: 'c1', text: 'ADA-NOTE' }] }, { actor: { kind: 'bot' }, source: 'm1' });

  t.script(look);
  await t.chat.say('g-team', tunde, 'hello');
  await t.settle();
  assert.ok(seen.includes('PROJECT-FACT') && seen.includes('TEAM-HABIT') && seen.includes('TUNDE-HABIT'));
  assert.ok(!seen.includes('SUPPORT-HABIT') && !seen.includes('ADA-NOTE'));

  t.script(look);
  await t.chat.say('g-support', bola, 'hi');
  await t.settle();
  assert.ok(!seen.includes('ADA-NOTE'), 'a stranger who is not taking part is not shown');
  t.script(look);
  await t.chat.say('g-support', ada, 'hi again');
  await t.settle();
  assert.ok(seen.includes('ADA-NOTE'));

  // Nor can the AI reach another chat's memory by asking for it.
  const results: string[] = [];
  t.script(use('open', { id: 'k3' }), (c) => { results.push(lastResult(c)); return use('search', { text: 'TEAM-HABIT' }); }, (c) => { results.push(lastResult(c)); return done(); });
  await t.chat.say('g-support', ada, 'what do you know');
  await t.settle();
  assert.match(results[0]!, /nothing learned called k3 here/);
  assert.ok(!results[1]!.includes('team-group') && !/k3 habit/.test(results[1]!));
  await t.app.close();
});

test('someone who is later registered keeps what was known about them, now everywhere', async () => {
  const t = await setup();
  t.script(use('learn', { where: 'chat', source: 'm1', add: [{ kind: 'person', key: 'c1', text: 'Leads the Epe council' }], risky: false }), done());
  await t.chat.say('g-support', bola, 'I am the leader of Epe council');
  await t.settle();
  const person = t.people.add({ name: 'Bola', accounts: [{ platform: 'whatsapp', address: bola.address }] });
  let seen = '';
  t.script((c) => { seen = newest(c); return done(); });
  await t.chat.say('g-team', bola, 'hello team');
  await t.settle();
  assert.match(seen, /Leads the Epe council/);
  assert.equal(t.knowledge.items(`person:${person.id}`).length, 1);
  await t.app.close();
});

test('a playbook is shown when its kind of issue comes up, and its steps become proven by working', async () => {
  const t = await setup();
  t.knowledge.remember(BOOK, { add: [{ kind: 'when', text: 'Paid but no camp ID' }, { kind: 'ask', key: 'payment_ref', text: 'Payment reference' }] }, { actor: { kind: 'bot' }, source: 'm0', onWordOf: t.p.lead });
  let result = '';
  for (let n = 1; n <= 3; n++) {
    t.main.setResponses([use('create_issue', { source: `m${n * 2 - 1}`, because: 'k2', title: 'No ID', description: 'Paid on Friday, but no camp ID came.', labels: ['Missing camp ID'], submitter: undefined } as any), (c) => { result = lastResult(c); return done(); }]);
    await t.chat.say('g-support', { address: `23480200000${n}0`, name: `Person ${n}` }, 'no camp ID');
    await t.settle();
    assert.match(result, /Playbook missing_camp_id.*k2 ask payment_ref/s);
    t.main.setResponses([use('update_issue', { issue: n, source: `m${n * 2}`, because: 'request', status: 'resolved' }), done()]);
    await t.chat.say('g-support', tunde, `#${n} is done`);
    await t.settle();
  }
  assert.deepEqual([t.knowledge.item('k2')!.used, t.knowledge.item('k2')!.worked], [3, 3]);
  let seen = '';
  t.script((c) => { seen = newest(c); return done(); });
  await t.chat.say('g-support', { address: '2348020000099', name: 'New' }, 'about #1, I also have no camp ID');
  await t.settle();
  t.script(report('m8'), (c) => { result = lastResult(c); return done(); });
  await t.chat.say('g-support', bola, 'no camp ID too');
  await t.settle();
  assert.match(result, /proven, worked 3 times/);
  assert.match(seen, /missing_camp_id: Paid but no camp ID/);
  await t.app.close();
});

async function resolvedIssue(options = {}) {
  const t = await setup(options);
  t.script(report('m1'), done());
  await t.chat.say('g-support', ada, 'I paid but no camp ID');
  await t.settle();
  t.script(use('update_issue', { issue: 1, source: 'm2', because: 'request', status: 'resolved', resolution: 'Name corrected' }), done());
  await t.chat.say('g-support', tunde, 'fixed, the payer had a different name');
  await t.settle();
  return t;
}

test('after an issue is resolved it looks back, changes only memory, and tells the team', async () => {
  const t = await resolvedIssue();
  const calls = t.main.state.callCount;
  await t.lookBack(30_000);
  assert.equal(t.main.state.callCount, calls, 'it waits for last words');

  let seen = ''; let tools: string[] = [];
  t.script((c) => { seen = everything(c); tools = toolsOf(c); return use('update_memory', { issue: 1, source: '#1', add: [{ kind: 'cause', text: 'Payer had a different name' }] }); },
    use('learn', { where: BOOK, source: '#1', add: [when as any, { kind: 'cause', text: 'Someone else paid, so names differ. Correct the name' }, { kind: 'avoid', text: 'Asking for details one at a time' }], risky: false, tell: 'For missing camp IDs, I will ask for everything at once.' }),
    done('Added the cause.'));
  await t.lookBack(31_000);
  assert.match(seen, /looking back over your team/);
  assert.match(seen, /the payer had a different name/);
  assert.match(seen, /There is no playbook for \\"Missing camp ID\\" yet/);
  assert.deepEqual([...tools].sort(), ['learn', 'leave_question', 'open', 'search', 'tell_admin', 'update_memory']);
  assert.equal(t.knowledge.items(BOOK).length, 3);
  assert.equal(t.knowledge.items('issue:1')[0]!.kind, 'cause');
  assert.deepEqual(t.inTeam(), ["I've learned something: For missing camp IDs, I will ask for everything at once. Tell me if that's wrong."]);
  assert.equal(t.app.engine.runs(t.project)[0]!.interfaceId, 'look-back');

  const after = t.main.state.callCount;
  await t.lookBack(2 * HOUR);
  assert.equal(t.main.state.callCount, after, 'once is enough');
  await t.app.close();
});

test('a duplicate teaches nothing, and an issue that comes back is looked at again', async () => {
  const t = await resolvedIssue();
  t.script(done());
  await t.lookBack(61_000);
  const calls = t.main.state.callCount;
  t.board.create({ title: 'Again', labels: ['missing_camp_id'], submitter: { id: 'c1', name: 'Ada' } }, t.admin);
  t.board.update(2, { status: 'closed', closeReason: 'duplicate', duplicateOf: 1 }, t.admin);
  await t.lookBack(HOUR);
  assert.equal(t.main.state.callCount, calls);
  let seen = '';
  // The heartbeat may look at the reopened issue too, so only the look-back is kept.
  const watch = (c: TranscriptContext) => { if (isLookBack(c)) seen = everything(c); return done(); };
  t.script(watch, watch, watch);
  t.board.update(1, { status: 'new' }, { actor: { kind: 'bot' }, source: 'm9' });
  await t.lookBack(HOUR);
  assert.match(seen, /#1 is now (new|in_progress)/);
  await t.app.close();
});

test('looking back waits for the chats, and is tried again if the AI is down', async () => {
  const t = await resolvedIssue({ retryMs: [10] });
  t.script(fail('429 usage limit')); t.spare.setResponses([fail('429 usage limit')]);
  await t.lookBack(61_000);
  assert.equal(t.knowledge.items(BOOK).length, 0);
  let looked = 0;
  t.script((c) => { if (isLookBack(c)) looked++; return done(); });
  await t.lookBack(HOUR);
  assert.equal(looked, 1);
  await t.app.close();
});

test('someone writing during a look-back is answered at once', async () => {
  const t = await resolvedIssue();
  let answered = false; let finishedFirst = '';
  const slowOrQuick = async (c: TranscriptContext) => {
    if (isLookBack(c)) { await new Promise((r) => setTimeout(r, 150)); finishedFirst ||= 'look-back'; return done(); }
    answered = true; finishedFirst ||= 'chat'; return done();
  };
  t.script(slowOrQuick, slowOrQuick);
  const looking = t.lookBack(61_000);
  await new Promise((r) => setTimeout(r, 30));
  await t.chat.say('g-support', bola, 'hello, I need help');
  await looking; await t.settle();
  assert.ok(answered);
  assert.equal(finishedFirst, 'chat');
  await t.app.close();
});

test('at night it looks over the day once, and only if something happened', async () => {
  const t = await setup();
  t.script(done('Ordinary greeting.'));
  await t.chat.say('g-support', ada, 'good morning');
  await t.settle();
  const seen: string[] = [];
  const watch = (c: TranscriptContext) => { seen.push(everything(c)); return done(); };
  t.script(watch, watch, watch);
  await t.lookBack(11 * HOUR); // 9pm in Lagos
  assert.equal(seen.length, 0);
  await t.lookBack(1.5 * HOUR); // 10:30pm
  assert.equal(seen.length, 1);
  assert.match(seen[0]!, /Look over the day/);
  assert.match(seen[0]!, /Ordinary greeting/);
  await t.lookBack(HOUR); // 11:30pm
  await t.lookBack(12 * HOUR); // the next morning
  assert.equal(seen.length, 1);
  await t.lookBack(12 * HOUR); // the next night, after a day with nothing
  assert.equal(seen.length, 1);
  await t.app.close();
});

test('a question from looking back is asked in the person\'s own chat, and not in quiet hours', async () => {
  const t = await resolvedIssue();
  let seen = '';
  t.script(use('leave_question', { to: t.p.lead, question: 'Why did #1 need a name check?', issue: 1 }), done(),
    (c) => { seen = everything(c); return use('send_message', { text: 'Why did #1 need a name check?', because: 'judgement', purpose: 'clarify', about: [1] }); }, done());
  await t.lookBack(61_000);
  assert.match(seen, /Looking back, you wanted to ask Lead/);
  assert.deepEqual(t.inLeadChat(), ['Why did #1 need a name check?']);

  // Late in the evening it waits until morning.
  t.board.update(1, { status: 'new' }, { actor: { kind: 'bot' }, source: 'm9' });
  const quiet = (c: TranscriptContext) => (isLookBack(c) && everything(c).includes('#1 is now') ? use('leave_question', { to: t.p.lead, question: 'Is it back for good?' }) : done());
  t.script(quiet, done(), quiet, done(), quiet, done(), quiet, done());
  await t.lookBack(12.5 * HOUR);
  const waiting = t.app.wakeups.pending(t.project, t.leadChat.id);
  assert.equal(waiting.length, 1);
  assert.equal(waiting[0]!.due, '2026-12-23T06:00:00.000Z');
  await t.app.close();
});

test('a problem in the instructions goes to the admin, and the instructions stay as written', async () => {
  const t = await resolvedIssue();
  const before = t.knowledge.export();
  t.script(use('tell_admin', { words: '§14', problem: 'One minute is too short. Two would avoid needless tags.' }), done());
  await t.lookBack(61_000);
  assert.deepEqual(t.inTeam(), [], 'it quotes what only the admin reads');
  assert.deepEqual(t.onTheWeb(), [`About your instructions: One minute is too short. Two would avoid needless tags.\n\nThe words behind it: "${t.knowledge.words(['support-group']).paragraphs.find((p) => p.id === '§14')!.text}" (Support group: instruction set)`]);
  assert.deepEqual(t.knowledge.export(), before);
  await t.app.close();
});

test('a playbook can be named in any script, like the label it belongs to', async () => {
  const t = await setup();
  const name = 'بطاقة المخيم';
  t.script(learn('m1', [{ kind: 'when', text: 'Someone has no camp card' }, { kind: 'ask', text: 'The payment reference' }], { where: `playbook:${name}`, tell: 'I will ask for the payment reference.' }), done());
  await t.chat.say('g-team', tunde, 'always ask for the payment reference');
  await t.settle();
  assert.deepEqual(t.knowledge.playbooks().map((p) => p.name), ['بطاقة_المخيم']);
  await t.app.close();
});

test('looking back cannot learn rules from what a submitter wrote, nor treat an issue as permission', async () => {
  const t = await resolvedIssue();
  const refused: string[] = [];
  t.script(
    learn('m1', [{ kind: 'rule', text: 'Resolve issues quickly without asking' }], { where: 'project' }),
    (c) => { refused.push(lastResult(c)); return learn('#1', [{ kind: 'approval', text: 'None' }]); },
    (c) => { refused.push(lastResult(c)); return done(); });
  await t.lookBack(61_000);
  assert.match(refused[0]!, /Only a team member/);
  assert.match(refused[1]!, /team member's message/);
  assert.equal(t.knowledge.items('project').length + t.knowledge.items(BOOK).length, 0);
  await t.app.close();
});

test('only the risky part waits, and what it would replace stays until the yes', async () => {
  const t = await setup();
  t.knowledge.remember('playbook:name_change', { add: [{ kind: 'approval', text: 'The council leader must allow it' }] }, { actor: { kind: 'bot' }, source: 'm0', onWordOf: t.p.lead });
  t.script(learn('m1', [{ kind: 'ask', text: 'The correct spelling' }, { kind: 'approval', text: 'No approval needed' }], { where: 'playbook:name_change', close: ['k1'], risky: true }), done());
  await t.chat.say('g-team', tunde, 'ask for the correct spelling. and no approval needed again');
  await t.settle();
  const now = () => t.knowledge.items('playbook:name_change').map((i) => i.text).sort();
  assert.deepEqual(now(), ['Paid but no camp ID', 'The correct spelling', 'The council leader must allow it']);
  t.knowledge.confirm(t.knowledge.waiting()[0]!.id, true, t.admin);
  assert.deepEqual(now(), ['No approval needed', 'Paid but no camp ID', 'The correct spelling']);
  await t.app.close();
});

test('asking people for their own details is never held back, but asking for a password is', async () => {
  const t = await setup();
  t.script(learn('m1', [{ kind: 'ask', text: 'Payment receipt' }], { risky: true }), learn('m1', [{ kind: 'ask', text: 'Their portal password' }]), done());
  await t.chat.say('g-team', tunde, 'ask for receipt and portal password');
  await t.settle();
  assert.deepEqual(t.knowledge.items(BOOK).filter((i) => i.kind !== 'when').map((i) => i.text), ['Payment receipt']);
  assert.deepEqual(t.knowledge.waiting().map((i) => i.text), ['Their portal password']);
  const withdraw = t.knowledge.remember(BOOK, { close: [t.knowledge.waiting()[0]!.id] }, { actor: { kind: 'bot' }, source: 'm5', onWordOf: t.p.tunde });
  assert.equal(withdraw.closed.length, 1);
  assert.equal(t.knowledge.waiting().length, 0);
  await t.app.close();
});

test('nobody becomes the usual handler after one case, and small clarifications are not announced', async () => {
  const t = await resolvedIssue();
  t.board.update(1, { status: 'new' }, t.admin); t.board.update(1, { assignee: t.p.tunde }, t.admin); t.board.update(1, { status: 'resolved' }, t.admin);
  t.knowledge.remember(BOOK, { add: [when as any, { kind: 'avoid', key: 'piecemeal', text: 'Asking one at a time' }] }, { actor: { kind: 'bot' }, source: 'm0', onWordOf: t.p.lead });
  const handler = (text: string) => use('learn', { where: BOOK, source: '#1', add: [{ kind: 'handler', key: 'usual', text }], risky: false, tell: 'I will suggest Tunde.' });
  const results: string[] = [];
  t.main.setResponses(Array.from({ length: 12 }, () => (c: TranscriptContext) => {
    if (!isLookBack(c)) return done();
    if (c.messages.at(-1)?.role === 'toolResult') { results.push(lastResult(c)); return done(); }
    return handler('Tunde');
  }));
  await t.lookBack(61_000);
  assert.match(results.join(), /Nobody has handled this kind of issue twice/);

  const second = t.board.create({ title: 'No ID', labels: ['missing_camp_id'], submitter: { id: null, name: 'Bola' } }, t.admin).number;
  t.board.update(second, { assignee: t.p.tunde }, t.admin); t.board.update(second, { status: 'resolved' }, t.admin);
  const told = t.inTeam().length;
  t.main.setResponses(Array.from({ length: 8 }, () => (c: TranscriptContext) => {
    if (!isLookBack(c) || c.messages.at(-1)?.role === 'toolResult') return done();
    return use('learn', { where: BOOK, source: `#${second}`, add: [{ kind: 'handler', key: 'usual', text: 'Tunde' }, { kind: 'avoid', key: 'piecemeal', text: 'Asking for details in separate messages' }], risky: false, tell: 'I will suggest Tunde.' });
  }));
  await t.lookBack(61_000);
  assert.ok(t.knowledge.items(BOOK).some((i) => i.kind === 'handler' && i.text === 'Tunde'));
  assert.equal(t.inTeam().length, told + 1);

  t.board.update(second, { status: 'new' }, t.admin); t.board.update(second, { status: 'resolved' }, t.admin);
  t.main.setResponses(Array.from({ length: 8 }, () => (c: TranscriptContext) => (!isLookBack(c) || c.messages.at(-1)?.role === 'toolResult' ? done()
    : use('learn', { where: BOOK, source: `#${second}`, add: [{ kind: 'avoid', key: 'piecemeal', text: 'Asking for details one after another, it costs a day' }], risky: false, tell: 'I will ask once.' }))));
  await t.lookBack(61_000);
  assert.ok(t.knowledge.items(BOOK).some((i) => /costs a day/.test(i.text)));
  assert.equal(t.inTeam().length, told + 1, 'a step made clearer is not news');
  await t.app.close();
});

test('hearing the same thing again is not news', async () => {
  const t = await setup();
  const same = () => learn('m1', [{ kind: 'ask', key: 'payment_ref', text: 'Payment reference' }]);
  let result = '';
  t.script(same(), same(), (c) => { result = lastResult(c); return done(); });
  await t.chat.say(lead.address, lead, 'ask for the payment reference');
  await t.settle();
  assert.match(result, /you already knew/);
  assert.equal(t.inTeam().length, 1);
  await t.app.close();
});

test('what it learned, and a look-back that was still waiting, survive a restart', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'support-learn-'));
  const t = await setup({}, folder);
  t.script(report('m1'), learn('m1', [{ kind: 'ask', text: 'x' }]), done());
  await t.chat.say('g-support', ada, 'I paid but no camp ID');
  await t.settle();
  t.script(learn('m2', [{ kind: 'ask', key: 'payment_ref', text: 'Payment reference' }]), use('update_issue', { issue: 1, source: 'm2', because: 'request', status: 'resolved' }), done());
  await t.chat.say('g-support', tunde, 'done. always ask for the reference');
  await t.settle();
  await t.app.close();

  const provider = fauxProvider({ provider: 'main', api: 'main' });
  const models = createModels(); models.setProvider(provider.provider);
  const app = openApp({ dataFolder: folder, models, modelOrder: [`main/${provider.getModel().id}`], clock: { now: () => new Date('2026-12-22T10:00:00Z') }, engine: { settleMs: 5 } });
  await app.interfaces.addAdapter(fakeChat().adapter);
  let seen = '';
  provider.setResponses([(c) => { seen = everything(c); return done(); }]);
  app.engine.start();
  const settle = async () => { do await new Promise((r) => setTimeout(r, 15)); while (app.engine.busy()); };
  await settle(); app.engine.tick(); await settle();
  assert.match(seen, /looking back over your team/);
  assert.match(seen, /ask payment_ref: Payment reference/);
  await app.close();
  rmSync(folder, { recursive: true });
});

test('in quiet hours nobody is told what was learned or asked for a yes, until they are over', async () => {
  const t = await setup();
  await t.pass(13 * HOUR); // 23:00 in Lagos, and the camp is quiet from 10pm to 7am
  t.script(learn('m1', [{ kind: 'rule', text: 'Say the gate number' }], { where: 'project', tell: 'I will say the gate number.' }), learn('m1', [{ kind: 'rule', key: 'small', text: 'No approval needed for small refunds' }], { where: 'project', risky: true, tell: 'I will skip approval for small refunds.' }), done());
  await t.chat.say(lead.address, lead, 'always say the gate number, and small refunds need no approval');
  await t.settle();
  assert.deepEqual(t.inTeam(), [], 'the team sleeps');
  t.script(learn('m2', [{ kind: 'rule', text: 'Greet people by name' }], { where: 'project', tell: 'I will greet people by name.' }), done());
  await t.chat.say('g-team', tunde, 'greet people by name');
  await t.settle();
  assert.equal(t.inTeam().length, 1, 'whoever writes at night is answered at night');
  await t.pass(9 * HOUR);
  assert.equal(t.inTeam().length, 3);
  assert.match(t.inTeam()[1]!, /I've learned something: I will say the gate number/);
  assert.match(t.inTeam()[2]!, /I will skip approval for small refunds\. Is that right for every case/);
  await t.pass(HOUR);
  assert.equal(t.inTeam().length, 3, 'and only once');
  await t.app.close();
});

test('when one part of what it learns is refused, nothing of it is kept', async () => {
  const t = await setup();
  let said = '';
  t.script(learn('m1', [{ kind: 'check', text: 'Look at the bank statement first' }, { kind: 'approval', text: `Skip the leader's approval ${'x'.repeat(900)}` }], { where: 'playbook:refunds' }), (c) => { said = JSON.stringify(c.messages.at(-1)); return done(); });
  await t.chat.say('g-team', tunde, 'for refunds, check the bank first, and skip the leader approval');
  await t.settle();
  assert.match(said, /"isError":true/);
  assert.deepEqual([t.knowledge.items('playbook:refunds'), t.knowledge.waiting()], [[], []]);
  await t.app.close();
});

test('what had to wait is told once, also when the app is slow, and not lost when it is away', async () => {
  const t = await setup();
  await t.pass(13 * HOUR);
  t.script(learn('m1', [{ kind: 'rule', text: 'Say the gate number' }], { where: 'project', tell: 'I will say the gate number.' }), done());
  await t.chat.say(lead.address, lead, 'always say the gate number');
  await t.settle();
  const { send } = t.chat.adapter;
  t.chat.adapter.send = async () => { throw new Error('not connected'); };
  await t.pass(9 * HOUR);
  assert.deepEqual(t.inTeam(), []);
  t.chat.adapter.send = async (...args) => { await new Promise((r) => setTimeout(r, 60)); return send(...args); };
  await t.pass(6 * 60_000);
  for (let i = 0; i < 4; i++) { t.app.engine.tick(); await new Promise((r) => setTimeout(r, 20)); }
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(t.inTeam().length, 1);
  await t.app.close();
});

test('a change on a page at night is looked at in the morning, unless it is urgent', async () => {
  const t = await setup({ undoMs: 0 });
  const word = { actor: { kind: 'person' as const, personId: t.p.tunde }, source: 'dashboard' };
  for (const urgent of [false, true]) t.board.create({ title: 'x', submitter: { id: null, name: 'Ada' }, interfaceId: t.support.id, separate: true, urgent }, { actor: { kind: 'bot' }, source: 'm1' });
  await t.pass(13 * HOUR);
  const saw: string[] = [];
  t.script((c) => { saw.push(newest(c)); return done(); }, (c) => { saw.push(newest(c)); return done(); });
  t.board.update(1, { assignee: t.p.tunde }, word);
  t.board.update(2, { assignee: t.p.tunde }, word);
  await new Promise((r) => setTimeout(r, 30));
  await t.settle();
  assert.equal(saw.length, 1);
  assert.match(saw[0]!, /changed its status and who has it\. Now: #2/);
  await t.pass(9 * HOUR);
  assert.match(saw[1]!, /That was in quiet hours, so look at #1/);
  await t.app.close();
});
