import { createModels, fauxProvider } from '@earendil-works/pi-ai';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openApp } from '../../src/app.ts';
import { ada, lead, tunde } from '../helpers.ts';
import { done, fail, lastResult, setup, use } from './setup.ts';

/** The camp, with someone at the admin's terminal. */
async function withOwner() {
  const t = await setup();
  const said: string[] = [];
  t.app.terminal.watch(t.project, (text) => { said.push(text); });
  const own = t.app.interfaces.list(t.project).find((c) => c.builtIn)!;
  return { ...t, said, own, ask: async (text: string) => { await t.app.terminal.say(t.project, 'Admin', text); await t.settle(); } };
}

test('the owner talks to the bot from the terminal, as themselves, and it can act for them', async () => {
  const t = await withOwner();
  let system = '';
  t.script((c) => { system = JSON.stringify(c); return use('send_message', { text: 'Done. I told the team.', because: 'request', purpose: 'answer' }); },
    use('send_message', { text: 'The portal is down until 5pm.', chat: 'team-group', because: 'request', purpose: 'inform' }), done());
  await t.ask('tell the team the portal is down until 5pm');
  assert.deepEqual(t.said, ['Done. I told the team.']);
  assert.deepEqual(t.inTeam(), ['The portal is down until 5pm.']);
  assert.match(system, /a private chat with Admin/);
  assert.match(system, /the project's admin[^"]*They wrote these instructions and run the project/);
  await t.app.close();
});

test('asked why, it reads its own records from other chats, and only the admin can', async () => {
  const t = await withOwner();
  t.script(use('create_issue', { source: 'm1', because: 'R6', title: 'No camp ID', description: 'Paid on Friday, but no camp ID came.', labels: ['Missing camp ID'] }), done('Stayed quiet, because Tunde was already typing.'));
  await t.chat.say('g-support', ada, 'I paid but no camp ID');
  await t.settle();
  let refused = '';
  t.script(use('my_records', { about: '#1' }), (c) => { refused = lastResult(c); return done(); });
  await t.chat.say(lead.address, lead, 'why did you not tag me?');
  await t.settle();
  assert.match(refused, /not found/);

  const seen: string[] = [];
  t.script(use('my_records', { about: '#1' }), (c) => { seen.push(lastResult(c)); return use('my_records', { about: '#7' }); }, (c) => { seen.push(lastResult(c)); return use('my_records', {}); }, (c) => { seen.push(lastResult(c)); return done(); });
  await t.ask('why did you not tag the lead for #1?');
  assert.match(seen[0]!, /in support-group.*I paid but no camp ID.*create_issue.*Tunde was already typing/s);
  assert.match(seen[1]!, /There are no records of that/);
  assert.match(seen[2]!, /in lead-chat/);
  await t.app.close();
});

test('what is said in one chat is never found from another, except by the admin', async () => {
  const t = await withOwner();
  t.script(done());
  await t.ask('Between us: the lantern budget is 900,000. Nobody else may know.');
  t.script(done());
  await t.chat.say('g-team', lead, 'the lantern supplier is not to be trusted', { files: [{ name: 'lantern quote.txt', mime: 'text/plain', read: async () => new TextEncoder().encode('lantern quote 900,000') }] });
  await t.settle();
  const last = (id: string) => t.app.interfaces.history(t.project, id, { limit: 5 }).filter((m) => m.from).at(-1)!;
  const [secret, team] = [last(t.own.id), last(t.team.id)];
  const [file] = team.files;
  /** Everything the assistant could try, one after the other, and what it was shown. */
  const tries = async (say: () => Promise<unknown>) => {
    const got: string[] = [];
    const steps = [use('search', { text: 'lantern' }), use('open', { id: secret.id }), use('open', { id: team.id }), use('open', { id: file!.id }), use('open', { id: t.own.slug }), use('open', { id: 'team-group' }),
      use('create_issue', { source: secret.id, because: 'request', title: 'Lanterns', description: 'Something about lanterns.' })];
    t.script(steps[0]!, ...steps.slice(1).map((next) => (c: any) => { got.push(lastResult(c)); return next; }), (c) => { got.push(lastResult(c)); return done(); });
    await say();
    await t.settle();
    return got;
  };
  for (const say of [() => t.chat.say('g-support', ada, 'what about the lanterns?'), () => t.chat.say(lead.address, lead, 'what did the owner say about the lanterns?')]) {
    const got = await tries(say);
    assert.equal(got.length, 7);
    assert.doesNotMatch(got.join('\n'), /900,000|not to be trusted/);
    assert.deepEqual(t.board.list(), [], 'and nothing can rest on it');
  }
  const admin = await tries(() => t.ask('what was said about the lanterns?'));
  assert.match(admin[0]!, /900,000.*not to be trusted|not to be trusted.*900,000/s);
  assert.match(admin[3]!, /lantern quote 900,000/);
  assert.match(admin[5]!, /Said lately in team-group:.*not to be trusted/s);
  await t.app.close();
});

test('a file on an issue can be opened wherever the issue is worked on', async () => {
  const t = await withOwner();
  t.script(use('create_issue', { source: 'm1', because: 'R6', title: 'No camp ID', description: 'Paid on Friday, but no camp ID came.' }), done());
  await t.chat.say('g-support', ada, 'I paid but no camp ID', { files: [{ name: 'receipt.txt', mime: 'text/plain', read: async () => new TextEncoder().encode('Paid 45,000') }] });
  await t.settle();
  let opened = '';
  t.script(use('open', { id: 'f1' }), (c) => { opened = lastResult(c); return done(); });
  await t.chat.say('g-team', lead, 'what does the receipt say?');
  await t.settle();
  assert.match(opened, /Paid 45,000/);
  await t.app.close();
});

test('the owner sees what every chat knows, and others see only their own', async () => {
  const t = await withOwner();
  t.knowledge.remember(`chat:${t.support.id}`, { add: [{ kind: 'person', key: 'c50', text: 'Coordinates the Epe delegates' }] }, { actor: { kind: 'bot' }, source: 'm0' });
  const look = async (say: () => Promise<unknown>) => {
    const seen: string[] = [];
    t.script(use('open', { id: 'memory' }), (c) => { seen.push(lastResult(c)); return use('search', { text: 'Epe' }); }, (c) => { seen.push(lastResult(c)); return done(); });
    await say();
    await t.settle();
    return seen;
  };
  for (const result of await look(() => t.ask('what do you know?'))) assert.match(result, /Coordinates the Epe delegates/);
  t.script(use('send_message', { text: 'They coordinate the Epe delegates.', because: 'k1', purpose: 'answer' }), done());
  await t.ask('who is c50?');
  assert.deepEqual(t.said, ['They coordinate the Epe delegates.']);
  for (const result of await look(() => t.chat.say('g-team', tunde, 'what do you know?'))) assert.doesNotMatch(result, /Coordinates the Epe/);
  await t.app.close();
});

test('"board" shows open and finished issues with their dates', async () => {
  const t = await withOwner();
  for (const title of ['No ID', 'Wrong name']) t.board.create({ title, submitter: { id: null, name: 'Ada' } }, t.admin);
  t.board.update(1, { status: 'resolved' }, t.admin);
  let seen = '';
  t.script(use('open', { id: 'board' }), (c) => { seen = lastResult(c); return done(); });
  await t.ask('what did we finish today?');
  assert.match(seen, /Open, 1:.*#2.*Wrong name.*opened.*Finished, 1.*#1.*No ID/s);
  await t.app.close();
});

test('what the owner teaches here is told to the team, but not repeated to the owner', async () => {
  const t = await withOwner();
  const teach = (source: string, key: string) => use('learn', { where: 'project', source, risky: false, tell: `I will ${key}.`, add: [{ kind: 'rule', key, text: `Always ${key}` }] });
  t.script(teach('m1', 'greet'), done());
  await t.ask('always greet people');
  assert.equal(t.inTeam().length, 1);
  assert.deepEqual(t.said, []);

  // With no team group to tell, the owner hears what was learned elsewhere, and isn't told twice what they said here.
  t.app.projects.update(t.project, { alertsTo: t.own.id });
  t.app.interfaces.remove(t.project, t.team.id);
  t.script(teach('m3', 'sign'), done());
  await t.ask('always sign');
  assert.deepEqual(t.said, []);
  t.script(teach('m4', 'thank'), done());
  await t.chat.say(lead.address, lead, 'always thank them');
  await t.settle();
  assert.equal(t.said.length, 1);
  assert.match(t.said[0]!, /I will thank/);
  await t.app.close();
});

test('the conversation is kept after closing, and only one copy can run at a time', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'support-owner-'));
  const provider = fauxProvider({ provider: 'main', api: 'main' });
  const models = createModels(); models.setProvider(provider.provider);
  const open = () => openApp({ dataFolder: folder, models, modelOrder: [`main/${provider.getModel().id}`] });
  const first = open();
  const { id } = first.projects.create({ name: 'Camp', botName: 'Helper' }, { name: 'Sam', about: '' });
  assert.equal(first.projects.people(id).list()[0]!.admin, true);
  assert.equal(first.projects.people(id).list()[0]!.userId, null);
  assert.throws(open, /already running in another window/);
  await first.close();
  const second = open();
  assert.equal(second.projects.list()[0]!.name, 'Camp');
  await second.close();
  rmSync(folder, { recursive: true });
});

test('every project comes with its own terminal and web, which cannot be removed and are not enough to publish', async () => {
  const t = await setup();
  const second = t.app.projects.create({ name: 'Conference', botName: 'Helper' }, { name: 'Admin', about: '' });
  const lines = [t.project, second.id].map((id) => t.app.interfaces.list(id).filter((c) => c.builtIn));
  assert.deepEqual(lines.map((list) => list.map((c) => c.name)), [['Terminal', 'Web'], ['Terminal', 'Web']]);
  assert.throws(() => t.app.projects.setState(second.id, 'published'), /at least one chat/);
  for (const line of lines[1]!) assert.throws(() => t.app.interfaces.remove(second.id, line.id), /can't be removed/);
  t.app.interfaces.addOwnLines(second.id);
  assert.equal(t.app.interfaces.list(second.id).length, 2, 'and there is never a second one');

  // What is said about one project stays in it.
  const heard: string[] = [];
  t.app.terminal.watch(t.project, () => { heard.push('camp'); });
  t.app.terminal.watch(second.id, () => { heard.push('conference'); });
  t.app.web.watch(second.id, () => { heard.push('conference on the web'); });
  t.script(use('learn', { where: 'project', source: 'm1', risky: false, tell: 'I will note it.', add: [{ kind: 'fact', text: 'It is in May' }] }), use('send_message', { text: 'Noted.', because: 'request', purpose: 'answer' }), done());
  await t.app.terminal.say(second.id, 'Admin', 'the conference is in May');
  await t.settle();
  assert.deepEqual(heard, ['conference']);
  assert.equal(t.app.knowledge(second.id).items('project').length, 1);
  assert.equal(t.knowledge.items('project').length, 0);
  assert.equal(t.app.interfaces.history(t.project, lines[0]![0]!.id).length, 0);
  await t.app.close();
});

test('the web and the terminal are two conversations, and what is learned in one holds in the other', async () => {
  const t = await withOwner();
  t.script(use('learn', { where: 'project', source: 'm1', risky: false, tell: 'I will call it the gate team.', add: [{ kind: 'fact', text: 'The print desk is now called the gate team' }] }), done());
  await t.ask('the print desk is called the gate team from now on');
  let seen = ''; let found = '';
  t.script((c) => { seen = JSON.stringify(c); return use('search', { text: 'print desk' }); }, (c) => { found = lastResult(c); return use('send_message', { text: 'You renamed it.', because: 'request', purpose: 'answer' }); }, done());
  await t.app.web.say(t.project, 'Admin', 'what did I tell you about the print desk?');
  await t.settle();
  assert.match(seen, /The print desk is now called the gate team/);
  assert.doesNotMatch(seen, /is called the gate team from now on/, 'the other conversation is not simply part of this one');
  assert.match(found, /is called the gate team from now on/, 'but it can be looked up');
  assert.deepEqual([t.onTheWeb(), t.said], [['You renamed it.'], []]);
  await t.app.close();
});

test('while paused, the terminal works, other chats are silent, and reminders for them wait', async () => {
  const t = await withOwner();
  t.script(use('wake_me', { after: '1 minute', reason: 'greet the team', because: 'judgement' }), done());
  await t.chat.say('g-team', tunde, 'say hi in a minute');
  await t.settle();
  t.app.projects.setState(t.project, 'paused');

  let system = ''; let refused = '';
  t.script((c) => { system = JSON.stringify(c); return use('send_message', { chat: 'support-group', text: 'Hello', because: 'request', purpose: 'inform' }); },
    (c) => { refused = lastResult(c); return use('send_message', { text: 'The project is paused, so I can only write here.', because: 'request', purpose: 'answer' }); }, done());
  await t.ask('say hello in the support group');
  assert.match(system, /The project is paused, so you work only where the admin is alone with you/);
  assert.match(system, /support-group: .*closed until the project is published/);
  assert.match(refused, /is paused, so nothing can be sent to Support group/);
  assert.deepEqual(t.said, ['The project is paused, so I can only write here.']);

  await t.pass(120_000);
  assert.deepEqual([...t.inTeam(), ...t.inSupport()], []);
  t.app.projects.setState(t.project, 'published');
  t.script(use('send_message', { text: 'Hi team', because: 'request', purpose: 'inform' }), done());
  await t.pass(1_000);
  assert.deepEqual(t.inTeam(), ['Hi team']);
  await t.app.close();
});

test('the web and the terminal are the last resort for reaching the admin, and of the two the one they used last', async () => {
  const t = await withOwner();
  t.script(done());
  await t.ask('hello');
  let system = '';
  const risky = (source: string) => use('learn', { where: 'project', source, risky: true, tell: 'I will skip approvals.', add: [{ kind: 'rule', key: source, text: `No approval needed ${source}` }] });
  t.script((c) => { system = JSON.stringify(c); return risky('m2'); }, done());
  await t.chat.say('g-team', tunde, 'no approval needed any more');
  await t.settle();
  assert.match(system, /terminal: .*Use it only when no other chat can reach them/);
  assert.equal(t.inTeam().length, 1);
  assert.equal(t.said.length, 0);

  t.app.projects.update(t.project, { alertsTo: null });
  t.app.interfaces.remove(t.project, t.team.id);
  t.script(risky('m4'), done());
  await t.chat.say(lead.address, lead, 'no approval needed at all');
  await t.settle();
  assert.equal(t.said.length, 1);
  assert.match(t.said[0]!, /Is that right for every case/);
  assert.deepEqual(t.onTheWeb(), []);

  // An alert finds the admin even when its chosen chat's app is down.
  t.app.projects.update(t.project, { alertsTo: t.support.id });
  t.chat.adapter.send = async () => { throw new Error('disconnected'); };
  t.main.setResponses([fail('401 unauthorized')]); t.spare.setResponses([fail('401 unauthorized')]);
  await t.app.terminal.say(t.project, 'Admin', 'hello?');
  for (let i = 0; i < 100 && t.said.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.match(t.said[1] ?? '', /can't reach the AI/);
  await t.app.close();
});
