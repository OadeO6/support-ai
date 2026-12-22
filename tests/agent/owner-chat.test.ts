import { createModels, fauxProvider } from '@earendil-works/pi-ai';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openApp } from '../../src/app.ts';
import { OWNER, terminalChat } from '../../src/interfaces/terminal.ts';
import { ada, lead, tunde } from '../helpers.ts';
import { done, lastResult, setup, use } from './setup.ts';

/** The camp, with the owner's own chat in the terminal. */
async function withOwner() {
  const t = await setup();
  const said: string[] = [];
  const terminal = terminalChat((text) => { said.push(text); });
  await t.app.interfaces.addAdapter(terminal.adapter);
  t.people.link(t.p.admin, { platform: 'terminal', address: OWNER });
  const own = t.app.interfaces.register({ project: t.project, adapter: 'terminal', kind: 'direct', chat: OWNER, name: 'Admin chat' });
  return { ...t, said, own, ask: async (text: string) => { await terminal.say('Admin', text); await t.settle(); } };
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
  assert.match(system, /owner and admin, who wrote these instructions/);
  await t.app.close();
});

test('asked why, it reads its own records from other chats, and only the admin can', async () => {
  const t = await withOwner();
  t.script(use('create_issue', { source: 'm1', because: 'S1', title: 'No camp ID', type: 'missing_camp_id' }), done('Stayed quiet, because Tunde was already typing.'));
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
  for (const title of ['No ID', 'Wrong name']) t.board.create({ title, type: 'x', submitter: { id: null, name: 'Ada' } }, t.admin);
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
