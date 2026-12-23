import { createModels, fauxProvider } from '@earendil-works/pi-ai';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { openApp } from '../../src/app.ts';
import { conversation, fromEdit, toEdit } from '../../src/cli/chat.ts';
import { Screen } from '../../src/cli/ui.ts';
import { done, fail, use } from '../agent/setup.ts';
import { fakeTerminal, KEYS } from './screen.ts';

const { enter, tab, esc, down, up, ctrlC, ctrlU } = KEYS;
const reply = (text: string) => [use('send_message', { text, because: 'request', purpose: 'answer' }), done()];

/** Someone sitting at the terminal, with a pretend AI. */
async function visit(t: TestContext, options: { projects?: string[]; open?: Parameters<typeof conversation>[2]; size?: [number, number]; edit?: (text: string) => Promise<string> } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'support-cli-'));
  const provider = fauxProvider({ provider: 'main', api: 'main', models: [{ id: 'fast', name: 'Fast One' }, { id: 'clever', name: 'Clever One' }] as any });
  const models = createModels(); models.setProvider(provider.provider);
  const app = openApp({ dataFolder: folder, models, modelOrder: ['main/fast'], engine: { settleMs: 5, maxWaitMs: 20 } });
  for (const name of options.projects ?? ['Camp', 'Conference']) app.projects.create({ name, botName: `${name} Helper` }, { name: 'Sam', about: 'Owner' });
  const seat = fakeTerminal(...(options.size ?? [100, 40]));
  const saved: string[][] = [];
  const screen = new Screen(seat.terminal);
  let left = false;
  const visiting = conversation(app, screen, options.open ?? {}, folder, (order) => { saved.push(order); }, options.edit).then(() => { left = true; });
  t.after(async () => { if (!left) await seat.type(esc, ctrlU, ctrlC, ctrlC); await visiting; await screen.stop(); await app.close(); rmSync(folder, { recursive: true }); });
  const project = (name: string) => app.projects.list().find((p) => p.name === name)!;
  return { ...seat, app, provider, folder, saved, project, visiting, left: () => left, prefs: () => JSON.parse(readFileSync(join(folder, 'cli.json'), 'utf8')) };
}

test('a new person answers three questions and is talking to the bot', async (t) => {
  const v = await visit(t, { projects: [] });
  await v.until(/Welcome[\s\S]*What is your name/);
  await v.type(enter);
  await v.until(/This is needed/);
  await v.type('Sam', enter);
  await v.until(/What is the project called/);
  await v.type(enter);
  await v.until(/What should the bot be called/);
  await v.type(enter);
  await v.until(/What should its instructions start from/);
  await v.type(enter);
  await v.until(/Camp Helper in Camp/);
  assert.equal(v.prefs().defaultProject, v.project('Camp').id);
  assert.ok(v.app.knowledge(v.project('Camp').id).read('rules.md'));
  v.provider.setResponses(reply('Hello **Sam**\n\n- one thing'));
  await v.type('hello', enter);
  await v.until(/● Camp Helper\s+Hello Sam\s+- one thing/);
});

test('typing / opens the commands, Tab completes them, and their choices follow', async (t) => {
  const v = await visit(t);
  await v.type('/');
  await v.until(/\/board\s+The open issues/);
  await v.type('d', 'e', 'f', tab);
  await v.until(/\/default\s[\s\S]*→ Camp\s+not published yet · default/);
  await v.type('C', 'o', 'n', tab, enter);
  await v.until(/✔ Conference now opens first/);
  assert.equal(v.prefs().defaultProject, v.project('Conference').id);
  await v.type('/bord', esc, enter);
  await v.until(/There is no \/bord\. Did you mean \/board\?/);
});

test('switching projects keeps them apart, and shows when another one has news', async (t) => {
  const v = await visit(t);
  await v.until(/Camp Helper in Camp/);
  await v.type('/project', enter);
  await v.until(/Switch to[\s\S]*Conference[\s\S]*\+ New project/);
  await v.type(down, enter);
  await v.until(/Conference Helper in Conference/);
  v.provider.setResponses(reply('It is in May.'));
  await v.type('when is it?', enter);
  await v.until(/It is in May/);
  const camp = v.project('Camp');
  const chat = v.app.interfaces.list(camp.id)[0]!;
  assert.equal(v.app.interfaces.history(camp.id, chat.id).length, 0);
  await v.app.interfaces.send(camp.id, chat.id, { text: 'A reminder' });
  await v.until(/Camp: 1 new/);
  assert.doesNotMatch(await v.see(), /A reminder/);
  await v.type('/project camp', esc, enter);
  await v.until(/A reminder/);
  assert.doesNotMatch((await v.see()).split('\n').filter(Boolean).at(-1)!, /1 new/);
});

test('a new project can be made from inside the chat, but not twice with one name', async (t) => {
  const v = await visit(t);
  await v.type('/new camp', enter);
  await v.until(/What is the project called/);
  await v.type('conference', enter);
  await v.until(/already a project with that name/);
  await v.type(ctrlU, 'Retreat', enter);
  await v.until(/What should the bot be called/);
  await v.type(enter);
  await v.until(/instructions start from/);
  v.provider.setResponses(reply('What usually goes wrong at a retreat?'));
  await v.type(enter);
  await v.until(/Retreat Helper in Retreat[\s\S]*It has no instructions yet[\s\S]*❯ Help me work out your instructions[\s\S]*What usually goes wrong/);
  assert.equal(v.app.projects.list().length, 3);
  assert.equal(v.app.knowledge(v.project('Retreat').id).read('rules.md'), undefined);
});

test('a draft of the instructions is read, edited by hand, accepted or thrown away with /draft', async (t) => {
  let typed = (text: string) => text;
  const v = await visit(t, { edit: async (text) => typed(text) });
  const knowledge = v.app.knowledge(v.project('Camp').id);
  await v.type('/draft', enter);
  await v.until(/There is no draft\. Say what you would like to change/);
  v.provider.setResponses([use('draft_instructions', { write: [{ path: 'instructions.md', text: 'We help campers.' }], assumed: ['Plain English'] }), ...reply('Have a look with /draft.')]);
  await v.type('/instructions be kind', enter);
  await v.until(/❯ About your instructions: be kind[\s\S]*Have a look[\s\S]*draft: \/draft/);

  await v.type('/draft', enter);
  await v.until(/The whole project: instruction set — new[\s\S]*We help campers\.[\s\S]*I assumed[\s\S]*Plain English[\s\S]*→ Leave it for now/);
  await v.type(enter);
  assert.equal(knowledge.read('instructions.md'), undefined);

  typed = (text) => text.replace('campers', 'campers and leaders');
  await v.type('/draft', enter);
  await v.until(/We help campers\.[\s\S]*→ Leave it/);
  await v.type(down, enter);
  await v.until(/We help campers and leaders\.[\s\S]*→ Leave it for now/);
  await v.type(up, enter);
  await v.until(/✔ In effect now/);
  assert.equal(knowledge.read('instructions.md'), 'We help campers and leaders.\n');
  assert.equal(knowledge.draft(), undefined);
  assert.doesNotMatch((await v.see()).split('\n').filter(Boolean).at(-1)!, /draft/);

  knowledge.saveDraft({ docs: { 'instructions.md': 'Something else' } });
  typed = () => 'all gone';
  await v.type('/draft', enter);
  await v.until(/Before[\s\S]*After[\s\S]*Something else[\s\S]*→ Leave it for now/);
  await v.type(down, enter);
  await v.until(/The lines with ===== are gone, so nothing was saved/);
  await v.type('/draft', enter);
  await v.until(/nothing was saved[\s\S]*→ Leave it for now/);
  await v.type(down, down, down, enter);
  await v.until(/Throw the draft away\?[\s\S]*→ Keep it/);
  await v.type(down, enter);
  await v.until(/The draft is gone/);
  assert.equal(knowledge.draft(), undefined);
  assert.equal(knowledge.read('instructions.md'), 'We help campers and leaders.\n');
});

test('one change can be left out of a draft', async (t) => {
  const v = await visit(t);
  const camp = v.project('Camp');
  const knowledge = v.app.knowledge(camp.id);
  const me = { actor: { kind: 'person' as const, personId: v.app.projects.people(camp.id).list()[0]!.id }, source: 'terminal' };
  knowledge.write('instructions.md', 'We help campers.\n\nWe are kind.\n\nWe are quick.', me);
  knowledge.saveDraft({ docs: { 'instructions.md': 'We help everyone.\n\nWe are kind.\n\nWe are slow.' } });
  await v.type('/draft', enter);
  await v.until(/We help everyone\.[\s\S]*→ Leave it for now[\s\S]*Leave out one change/);
  await v.type(down, down, enter);
  await v.until(/Which change should be left out\?[\s\S]*We help everyone\.[\s\S]*We are slow\./);
  await v.type(down, enter);
  await v.until(/left out\?[\s\S]*Draft|What would you like to do\?/);
  assert.equal(knowledge.draft()!.docs['instructions.md'], 'We help everyone.\n\nWe are kind.\n\nWe are quick.\n');
});

test('a draft edited as one text comes back the same', () => {
  const docs = { 'instructions.md': '# One\n\n== not a mark ==\n', 'interfaces/a-b/rules.md': '**R1** Never x.\n', 'settings.md': '' };
  assert.deepEqual(Object.fromEntries(Object.entries(fromEdit(toEdit(docs))).map(([path, text]) => [path, text.trim()])), Object.fromEntries(Object.entries(docs).map(([path, text]) => [path, text.trim()])));
});

test('issues and people complete, and files are found and sent', async (t) => {
  const v = await visit(t);
  const camp = v.project('Camp');
  v.app.projects.people(camp.id).add({ name: 'Tunde', team: true });
  v.app.board(camp.id).create({ title: 'Charged twice', type: 'x', submitter: { id: null, name: 'Bola' } }, { actor: { kind: 'bot' }, source: 'm1' });
  await v.type('g', 'i', 'v', 'e', ' ', '#');
  await v.until(/#1\s+Charged twice, from Bola/);
  await v.type(tab, 't', 'o', ' ', '@', 't');
  await v.until(/→ Tunde/);
  await v.type(tab);
  await v.until(/give #1 to Tunde/);
  await v.type(ctrlU);

  process.env.SUPPORT_CWD = v.folder;
  writeFileSync(join(v.folder, 'my notes.txt'), 'The gate opens at 8');
  v.provider.setResponses(reply('Got it.'));
  await v.type('/file m', tab, ' what is this', enter);
  await v.until(/❯ \[my notes\.txt\] what is this/);
  await v.until(/Got it/);
  await v.type('/file nothing.txt', enter);
  await v.until(/There is no file at/);
  delete process.env.SUPPORT_CWD;
});

test('the model can be changed without leaving, and is remembered', async (t) => {
  const v = await visit(t);
  await v.type('/model', enter);
  await v.until(/Which model\?[\s\S]*Clever One/);
  await v.type(down, enter);
  await v.until(/Now using clever/);
  assert.deepEqual(v.saved, [['main/clever']]);
  assert.deepEqual(v.app.accounts.order(), ['main/clever']);
});

test('pasted lines stay one message, strange characters are harmless, and a failing AI is explained', async (t) => {
  const v = await visit(t);
  v.provider.setResponses(reply('Two lines.\x1b]0;hacked\x07 \x1b[2Jfine'));
  await v.type('\x1b[200~first line\nsecond line\x1b[201~', enter);
  await v.until(/Two lines\.[\s\S]*fine/);
  const { id } = v.project('Camp');
  const history = v.app.interfaces.history(id, v.app.interfaces.list(id)[0]!.id);
  assert.equal(history.filter((m) => m.from).length, 1);
  assert.match(await v.see(), /Camp Helper in Camp/);
  v.provider.setResponses([fail('429 usage limit reached')]);
  await v.type('hello?', enter);
  await v.until(/can't reach the AI right now \(the usage limit is reached\)/);
});

test('it fits a phone-sized window, and Ctrl+C clears first and leaves the second time', async (t) => {
  const v = await visit(t, { size: [40, 20] });
  await v.type('/help', enter);
  await v.until(/Shift\+Enter/);
  await v.type('zebra');
  await v.until(/zebra/);
  await v.type(ctrlC);
  await v.until(/^(?![\s\S]*zebra)/);
  await v.type(ctrlC);
  await v.until(/Press Ctrl\+C again to leave/);
  assert.equal(v.left(), false);
  await v.type(ctrlC);
  await v.visiting;
  assert.equal(v.left(), true);
});
