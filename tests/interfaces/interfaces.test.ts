import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatEvent } from '../../src/interfaces/index.ts';
import { ada, bola, campProject, lead, tunde } from '../helpers.ts';

test('nothing is read or saved from a chat that is not registered', async () => {
  const { chat, db, interfaces } = await campProject();
  let heard = 0;
  interfaces.on(() => heard++);
  await chat.say('g-family', ada, 'private family talk');
  await chat.say(ada.address, ada, 'a private message to the bot');
  assert.equal(heard, 0);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM messages').get() as any).n, 0);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM contacts').get() as any).n, 0);
});

test('the bot is deaf and silent unless the project is published', async () => {
  const { chat, interfaces, projects, project, support } = await campProject();
  projects.setState(project, 'paused');
  await chat.say('g-support', ada, 'hello');
  assert.equal(interfaces.history(project, support.id).length, 0);
  await assert.rejects(interfaces.send(project, support.id, { text: 'hi' }), /is paused, so nothing can be sent/);
  assert.equal(chat.sent.length, 0);
});

test('nothing can be sent to a removed interface or another project\'s chat', async () => {
  const { chat, interfaces, projects, project, support, owner } = await campProject();
  const other = projects.create({ name: 'Other', botName: 'Bot' }, owner);
  await assert.rejects(interfaces.send(other.id, support.id, { text: 'hi' }), /not registered/);
  interfaces.remove(project, support.id);
  await assert.rejects(interfaces.send(project, support.id, { text: 'hi' }), /not registered/);
  assert.equal(chat.sent.length, 0);
  assert.throws(() => interfaces.remove(project, interfaces.list(project)[0]!.id), /at least one/);
});

test('people are recognised by number, and tags survive the trip both ways', async () => {
  const { chat, interfaces, project, support, tundePerson } = await campProject();
  await chat.say('g-support', ada, 'I paid but no camp ID');
  const reply = await chat.say('g-support', lead, `@${tunde.address} take this`, { replyTo: 'x1', tags: [tunde.address] });
  const [first, second] = interfaces.history(project, support.id);
  assert.equal(first!.from!.person, undefined);
  assert.equal(second!.from!.person?.team, true);
  assert.equal(second!.replyTo, first!.id);
  const tagged = second!.text.match(/@(c\d+)/)![1]!;
  assert.equal(interfaces.contact(project, tagged)?.person?.id, tundePerson.id);

  const sent = await interfaces.send(project, support.id, { text: `@${tundePerson.id} @${first!.from!.id} asked again`, replyTo: second!.id });
  assert.equal(chat.sent[0]!.message.text, `@${tunde.address} @${ada.address} asked again`);
  assert.deepEqual(chat.sent[0]!.message.tags.map((t) => t.name), ['Tunde', 'Ada']);
  assert.equal(chat.sent[0]!.message.replyTo, reply);
  assert.equal(sent.from, null);
  await assert.rejects(interfaces.send(project, support.id, { text: '@p999 hi' }), /Nobody/);
});

test('a number that starts with another number is not mixed up', async () => {
  const { chat, interfaces, project, support } = await campProject();
  await chat.say('g-support', ada, '@23480 and @2348099', { tags: ['23480', '2348099'] });
  const ids = interfaces.history(project, support.id)[0]!.text.match(/@c\d+/g)!;
  assert.equal(new Set(ids).size, 2);
});

test('apps without tags or reactions still get a usable message', async () => {
  const { chat, interfaces, project, support, tundePerson } = await campProject([], { tags: false, reactions: false, replies: false });
  await chat.say('g-support', ada, 'hello');
  const [message] = interfaces.history(project, support.id);
  await interfaces.send(project, support.id, { text: `@${tundePerson.id} please look`, replyTo: message!.id });
  assert.equal(chat.sent[0]!.message.text, 'Tunde please look');
  assert.equal(chat.sent[0]!.message.replyTo, undefined);
  await assert.rejects(interfaces.react(project, message!.id, '👍'), /doesn't support reactions/);
});

test('repeated, edited, deleted and reacted-to messages are handled', async () => {
  const { chat, interfaces, project, support } = await campProject();
  const events: ChatEvent[] = [];
  interfaces.on((e) => events.push(e));
  const at = new Date().toISOString();
  await chat.say('g-support', ada, 'first', { id: 'same' });
  await chat.say('g-support', ada, 'first', { id: 'same' });
  await chat.emit({ type: 'edit', chat: 'g-support', from: bola, id: 'same', text: 'hijacked', at });
  await chat.emit({ type: 'edit', chat: 'g-support', from: ada, id: 'same', text: 'better words', at });
  await chat.emit({ type: 'reaction', chat: 'g-support', from: tunde, to: 'same', emoji: '👀', at });
  assert.equal(interfaces.search(project, 'better').length, 1);
  await chat.emit({ type: 'delete', chat: 'g-support', from: ada, id: 'same', at });
  const [message] = interfaces.history(project, support.id);
  assert.deepEqual(events.map((e) => e.type), ['message', 'edit', 'reaction', 'delete']);
  assert.deepEqual([message!.text, message!.deleted, message!.reactions[0]!.emoji], ['', true, '👀']);
  assert.equal(interfaces.search(project, 'better').length, 0);
});

test('messages stay in order even when a file is slow, and a broken file does not lose the message', async () => {
  const { chat, interfaces, project, support } = await campProject();
  const slow = { name: 'receipt.jpg', mime: 'image/jpeg', read: () => new Promise<Uint8Array>((done) => setTimeout(() => done(new Uint8Array([1, 2])), 40)) };
  const broken = { name: 'scan.pdf', mime: 'application/pdf', read: async () => { throw new Error('gone'); } };
  const silenced = console.error; console.error = () => {};
  await Promise.all([chat.say('g-support', ada, 'my receipt', { files: [slow] }), chat.say('g-support', ada, 'and this', { files: [broken] })]);
  console.error = silenced;
  const [one, two] = interfaces.history(project, support.id);
  assert.equal(one!.text, 'my receipt');
  assert.match(two!.text, /scan.pdf could not be downloaded/);
  assert.equal((await interfaces.readFile(project, one!.files[0]!.id))!.data.byteLength, 2);
  assert.equal(await interfaces.readFile('pr99', one!.files[0]!.id), undefined);
});

test('a private chat can only be registered for someone the project knows', async () => {
  const { interfaces, project, chat } = await campProject();
  const make = (address: string) => interfaces.register({ project, adapter: 'fake', kind: 'direct', chat: address, name: 'Lead chat' });
  assert.throws(() => make(ada.address), /Add this number/);
  const direct = make(`+${lead.address}`);
  assert.throws(() => make(lead.address), /already registered/);
  await chat.say(lead.address, lead, 'hello there');
  assert.equal(interfaces.history(project, direct.id).length, 1);
  assert.deepEqual(await interfaces.availableGroups('fake'), []);
});
