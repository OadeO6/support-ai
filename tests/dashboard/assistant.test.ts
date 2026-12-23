// The admin's conversation with the assistant on the web, with a pretend AI.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openStore } from '../../src/agent/store.ts';
import { ada, lead, tunde } from '../helpers.ts';
import { done, use } from '../agent/setup.ts';
import { withPages } from './setup.ts';

async function talking() {
  const t = await withPages();
  const url = `${t.base}/assistant`;
  const write = async (text: string, files: File[] = []) => {
    const form = new FormData();
    form.set('text', text);
    for (const file of files) form.append('file', file);
    const response = await t.admin.send('POST', `/projects/${t.project}/assistant`, form);
    await t.settle();
    return response.status;
  };
  const talk = async () => (await t.admin.get(url)).body as { messages: any[]; older: boolean; state: string; doing: string | null };
  return { ...t, url, write, talk, answer: (text: string) => use('send_message', { text, because: 'request', purpose: 'answer' }) };
}

test('the admin writes, and sees what it looked at, what it changed and what it noted, each with a way back', async () => {
  const t = await talking();
  t.script(use('create_issue', { source: 'm1', because: 'R6', title: 'No camp ID', description: 'Paid on Friday, but no camp ID came.', labels: ['Camp ID'] }), done());
  await t.chat.say('g-support', ada, 'I paid but no camp ID');
  await t.settle();

  t.script(use('open', { id: 'support-group' }), use('open', { id: '#1' }), use('open', { id: '#1' }),
    use('update_issue', { issue: 1, source: 'm2', because: 'request', assignee: t.p.tunde }),
    use('learn', { where: 'project', source: 'm2', risky: false, tell: 'I will look at pictures first.', add: [{ kind: 'rule', text: 'Look at pictures before asking for something' }] }),
    t.answer('Done. Tunde has it.'), done());
  assert.equal(await t.write('give #1 to Tunde, and look at pictures before you ask'), 200);
  const [mine, answer] = (await t.talk()).messages;
  assert.deepEqual([mine.mine, mine.text, answer.mine, answer.text], [true, 'give #1 to Tunde, and look at pictures before you ask', false, 'Done. Tunde has it.']);
  assert.deepEqual(answer.looked, ['Read Support group', 'Looked at #001'], 'each once, and only looking');
  assert.deepEqual(answer.changed.map((c: any) => [c.issue.number, c.issue.assignee.name, c.did, c.entry !== null]), [[1, 'Tunde', 'assigned this to Tunde', true]]);
  assert.deepEqual(answer.noted.map((n: any) => [n.text, n.where, n.now]), [['Look at pictures before asking for something', 'in every interface', 'holds']]);

  assert.equal((await t.admin.post(`${t.base}/issues/1/undo`, { entry: answer.changed[0].entry })).status, 200);
  assert.equal(t.board.get(1)!.assignee, null);
  assert.equal((await t.admin.post(`${t.url}/learned/${answer.noted[0].id}/undo`)).status, 200);
  assert.deepEqual(t.knowledge.items('project'), []);
  assert.equal((await t.talk()).messages[1].noted[0].now, 'undone');
  assert.equal((await t.admin.post(`${t.url}/learned/${answer.noted[0].id}/undo`)).status, 404, 'only once');
  await t.app.close();
});

test('only the admin can read it, write in it, or touch the draft', async () => {
  const t = await talking();
  const member = await t.member(t.p.tunde, 'tunde@example.com');
  t.script(done());
  const file = await t.write('Between us', [new File(['secret'], 'plan.txt', { type: 'text/plain' })]);
  assert.equal(file, 200);
  const form = new FormData(); form.set('text', 'hello');
  assert.equal((await member.get(t.url)).status, 403);
  assert.equal((await member.send('POST', t.url, form)).status, 403);
  for (const path of ['assistant/files/f1', 'assistant/search?text=x', 'draft']) assert.equal((await member.get(`${t.base}/${path}`)).status, 403);
  for (const path of ['assistant/learned/k1/undo', 'draft/accept', 'draft/discard', 'draft/leave-out', 'draft/put-back']) assert.equal((await member.post(`${t.base}/${path}`, { stamp: 'x', path: 'x', index: 0 })).status, 403);

  const own = await t.admin.send('GET', `${t.url}/files/f1`);
  assert.deepEqual([own.status, await own.text(), own.headers.get('content-disposition')?.startsWith('attachment')], [200, 'secret', true]);
  t.script(done());
  await t.chat.say('g-team', tunde, 'a file', { files: [{ name: 'other.txt', mime: 'text/plain', read: async () => new TextEncoder().encode('from the team') }] });
  await t.settle();
  assert.equal((await t.admin.get(`${t.url}/files/f2`)).status, 404, 'a file of another chat is not part of this one');
  await t.app.close();
});

test('something risky waits for a yes, which the page can give', async () => {
  const t = await talking();
  t.app.projects.update(t.project, { alertsTo: null });
  t.app.interfaces.remove(t.project, t.team.id);
  const risky = (source: string, text: string) => use('learn', { where: 'project', source, risky: true, tell: `${text}.`, add: [{ kind: 'rule', key: source, text }] });
  t.script(risky('m1', 'Refunds under 5,000 need no approval'), done());
  await t.chat.say('2348010000001', { address: '2348010000001', name: 'Lead' }, 'small refunds need no approval');
  await t.settle();
  const ask = (await t.talk()).messages.at(-1);
  assert.match(ask.text, /^@?Admin .*Refunds under 5,000 need no approval/);
  assert.deepEqual([ask.asks !== null, ask.noted], [true, []]);
  assert.equal((await t.admin.post(`${t.url}/learned/${ask.asks.id}/answer`, { yes: true })).status, 200);
  assert.deepEqual(t.knowledge.items('project').map((i) => i.text), ['Refunds under 5,000 need no approval']);
  assert.equal((await t.talk()).messages.at(-1).asks, null);
  assert.equal((await t.admin.post(`${t.url}/learned/${ask.asks.id}/answer`, { yes: true })).status, 409);
  await t.app.close();
});

test('the draft: each change where it belongs, one left out, and accepted only as it was shown', async () => {
  const t = await talking();
  const before = t.knowledge.read('interfaces/support-group/rules.md')!;
  t.script(use('draft_instructions', { write: [{ path: 'interfaces/support-group/rules.md', text: `${before}\n- Never leave someone who is locked out without an answer.` }, { path: 'interfaces/team-group/rules.md', text: '- Keep it short.' }], assumed: ['Locked out means they have nowhere to sleep.'] }),
    use('show_draft', {}), t.answer('Is that right?'), done());
  await t.write('nobody who is locked out may be left without an answer');
  const { messages } = await t.talk();
  assert.deepEqual(messages.map((m) => m.draft), [null, 'now', null]);
  const { draft } = (await t.admin.get(`${t.base}/draft`)).body;
  assert.deepEqual(draft.changes.map((c: any) => [c.title, c.was.length, c.now.length]), [['Support group, rule set', 0, 1], ['Team group, rule set', 0, 1]]);
  assert.deepEqual(draft.assumed, ['Locked out means they have nowhere to sleep.']);
  assert.equal((await t.admin.get(t.base)).body.draft, 2);

  const leaveOut = async (stamp: string) => (await t.admin.post(`${t.base}/draft/leave-out`, { stamp, path: 'interfaces/team-group/rules.md', index: 0 })).body.stamp as string;
  assert.equal((await t.admin.post(`${t.base}/draft/put-back`, { stamp: await leaveOut(draft.stamp) })).status, 200);
  assert.deepEqual((await t.admin.get(`${t.base}/draft`)).body.draft, draft, 'exactly as it was');
  await leaveOut(draft.stamp);
  assert.equal((await t.admin.post(`${t.base}/draft/accept`, { stamp: draft.stamp })).status, 409, 'it is no longer what was shown');
  const now = (await t.admin.get(`${t.base}/draft`)).body.draft;
  assert.equal(now.changes.length, 1);
  assert.equal((await t.admin.post(`${t.base}/draft/accept`, { stamp: now.stamp })).status, 200);
  assert.match(t.knowledge.read('interfaces/support-group/rules.md')!, /Never leave someone who is locked out/);
  assert.equal(t.knowledge.read('interfaces/team-group/rules.md'), undefined);
  assert.equal((await t.admin.get(`${t.base}/draft`)).body.draft, null);
  assert.deepEqual((await t.talk()).messages.map((m) => [m.draft, m.decided]), [[null, null], ['before', { accepted: true, changes: 1 }], [null, null]]);
  await t.app.close();
});

test('the admin\'s own words are recognised when it quotes them, and older messages come in pages', async () => {
  const t = await talking();
  const { text } = t.knowledge.words(['support-group']).paragraphs.at(-1)!;
  t.script(t.answer(`Your words led to it:\n\n> ${text.replace(/\n/g, '\n> ')}\n\nShall we change them?`), done());
  await t.write('why did you do that?');
  const [, answer] = (await t.talk()).messages;
  assert.deepEqual(answer.quotes.map((q: any) => q.where), ['Support group, instruction set']);
  for (let i = 0; i < 42; i++) { t.script(done()); await t.write(`note ${i}`); }
  const latest = await t.talk();
  assert.deepEqual([latest.messages.length, latest.older, latest.messages.at(-1).text], [40, true, 'note 41']);
  const { body } = await t.admin.get(`${t.url}?before=${latest.messages[0].id}`);
  assert.deepEqual([body.messages.length, body.older, body.messages[0].text], [4, false, 'why did you do that?']);
  await t.app.close();
});

test('while no AI account can answer, the page says so, and the message is kept', async () => {
  const t = await talking();
  const { fail } = await import('../agent/setup.ts');
  t.main.setResponses([fail('429 usage limit')]); t.spare.setResponses([fail('429 usage limit')]);
  const form = new FormData(); form.set('text', 'are you there?');
  await t.admin.send('POST', t.url, form);
  for (let i = 0; i < 100 && (await t.talk()).state !== 'stuck'; i++) await new Promise((r) => setTimeout(r, 10));
  const { state, messages } = await t.talk();
  assert.deepEqual([state, messages[0].text], ['stuck', 'are you there?']);
  await t.app.close();
});

test('what became of something it noted: agreed, changed and ended are told apart from taken back', async () => {
  const t = await talking();
  const learn = (source: string, add: object[], risky = false) => use('learn', { where: 'project', source, risky, tell: 'From now on.', add } as any);
  t.app.projects.update(t.project, { alertsTo: null });
  t.knowledge.write('settings.md', 'Time zone: Africa/Lagos', t.word);
  t.knowledge.remember('project', { add: [{ kind: 'rule', key: 'refunds', text: 'Every refund needs approval' }] }, { ...t.word, source: 'm1' });
  t.script(learn('m1', [{ kind: 'rule', key: 'refunds', text: 'Refunds under 5,000 need no approval' }], true), done());
  t.app.interfaces.remove(t.project, t.team.id);
  await t.chat.say(lead.address, lead, 'small refunds need no approval');
  await t.settle();
  const asked = (await t.talk()).messages.at(-1);
  await t.admin.post(`${t.url}/learned/${asked.asks.id}/answer`, { yes: true });
  const after = (await t.talk()).messages.at(-1);
  assert.deepEqual([after.asks, after.noted.map((n: any) => [n.text, n.now])], [null, [['Refunds under 5,000 need no approval', 'holds']]]);
  assert.equal((await t.admin.post(`${t.url}/learned/${after.noted[0].id}/undo`)).status, 200);
  assert.deepEqual(t.knowledge.items('project').map((i) => i.text), ['Every refund needs approval'], 'what held before is back, and not the question');

  t.script(learn('m3', [{ kind: 'rule', key: 'a', text: 'Ask for the receipt' }, { kind: 'notice', key: 'n', text: 'The portal is down', until: '3 hours' }]), t.answer('Noted.'), done());
  await t.write('ask for the receipt, and the portal is down for 3 hours');
  t.script(learn('m5', [{ kind: 'rule', key: 'a', text: 'Ask for the receipt and the date' }]), t.answer('Noted.'), done());
  await t.write('and the date');
  await t.pass(4 * 3_600_000);
  assert.deepEqual((await t.talk()).messages.at(-3).noted.map((n: any) => n.now), ['changed', 'ended']);
  await t.app.close();
});

test('a decision and a new draft stand where they belong, however much was said since', async () => {
  const t = await talking();
  const draft = (path: string, text: string) => use('draft_instructions', { write: [{ path, text }] });
  t.script(draft('interfaces/team-group/rules.md', '- Keep it short.'), use('show_draft', {}), done());
  await t.write('keep it short in the team group');
  await t.admin.post(`${t.base}/draft/accept`, { stamp: (await t.admin.get(`${t.base}/draft`)).body.draft.stamp });
  t.script(draft('interfaces/support-group/rules.md', '- Never answer at night.'), t.answer('And at weekends?'), done());
  await t.write('never answer at night');
  assert.deepEqual((await t.talk()).messages.map((m) => [m.draft, m.decided?.accepted ?? null]), [[null, null], ['before', true], [null, null], [null, null]], 'the new one has not been shown yet');
  const web = t.app.interfaces.list(t.project).find((c) => c.adapter === 'web')!;
  const store = openStore(t.app.db);
  for (let i = 0; i < 120; i++) store.addRun({ project: t.project, interfaceId: web.id, startedAt: '2030-01-01T00:00:00Z', endedAt: '2030-01-01T00:00:01Z', model: null, saw: '', steps: [], note: '', error: null, tokensIn: 0, tokensOut: 0, cost: 0 });
  assert.equal((await t.talk()).messages[1].draft, 'before');
  await t.app.close();
});

test('a message sent again because the answer got lost is saved once', async () => {
  const t = await talking();
  const send = (key: string) => { const form = new FormData(); form.set('text', 'One\r\nTwo'); form.set('key', key); return t.admin.send('POST', t.url, form); };
  t.script(done(), done());
  await Promise.all([send('the-same-key'), send('the-same-key')]);
  await send('the-same-key');
  await send('another-key');
  await t.settle();
  assert.deepEqual((await t.talk()).messages.map((m) => m.text), ['One\nTwo', 'One\nTwo']);
  await t.app.close();
});
