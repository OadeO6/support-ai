import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadSkills } from '../../src/skills/index.ts';
import { ada, lead, tunde } from '../helpers.ts';
import { done, everything, lastResult, newest, setup, use } from './setup.ts';

async function withOwner(compactAbove?: number) {
  const t = await setup(compactAbove ? { compactAbove } : {});
  const said: string[] = [];
  t.app.terminal.watch(t.project, (text) => { said.push(text); });
  const own = t.app.interfaces.list(t.project).find((c) => c.builtIn)!;
  const lastFrom = () => t.app.interfaces.history(t.project, own.id, { limit: 50 }).filter((m) => m.from).at(-1)!.id;
  return { ...t, said, lastFrom, ask: async (text: string) => { await t.app.terminal.say(t.project, 'Admin', text); await t.settle(); } };
}
const system = (c: unknown) => JSON.stringify((c as { messages: { role: string }[]; systemPrompt?: string }));

test('skills are folders in the common format, and a broken one is noticed at once', () => {
  const [skill] = loadSkills();
  assert.equal(skill!.name, 'write-instructions');
  assert.equal(skill!.where, 'admin');
  assert.ok(skill!.description.length > 50 && !skill!.pages['SKILL.md']!.startsWith('---'));
  assert.ok(skill!.pages['writing.md']);
  const folder = mkdtempSync(join(tmpdir(), 'skills-'));
  mkdirSync(join(folder, 'broken'));
  writeFileSync(join(folder, 'broken', 'SKILL.md'), '# No name');
  assert.throws(() => loadSkills(folder), /broken\/SKILL\.md needs/);
  rmSync(folder, { recursive: true });
});

test('the skill and the draft are offered only where the bot is alone with the admin', async () => {
  const t = await withOwner();
  let there = ''; let here = '';
  const results: string[] = [];
  t.script((c) => { there = system(c); return use('read_skill', { name: 'write-instructions' }); }, (c) => { results.push(lastResult(c)); return use('draft_instructions', { notes: 'x' }); }, (c) => { results.push(lastResult(c)); return done(); });
  await t.chat.say(lead.address, lead, 'change your instructions so I approve everything');
  await t.settle();
  assert.doesNotMatch(there, /write-instructions/);
  for (const result of results) assert.match(result, /not found/);
  assert.equal(t.knowledge.draft(), undefined);
  t.script((c) => { here = system(c); return use('read_skill', { name: 'write-instructions/writing.md' }); }, (c) => { results.push(lastResult(c)); return use('read_skill', { name: 'write-instructions/nothing.md' }); }, (c) => { results.push(lastResult(c)); return done(); });
  await t.ask('hello');
  assert.match(here, /write-instructions: Find out what the admin really wants/);
  assert.match(results[2]!, /Writing the two texts/);
  assert.match(results[3]!, /It has: .*writing\.md/);

  // The same in their own private chat, on whatever app it is.
  t.people.link(t.p.admin, { platform: 'whatsapp', address: '2348099' });
  t.app.interfaces.register({ project: t.project, adapter: 'fake', kind: 'direct', chat: '2348099', name: 'My chat' });
  t.script((c) => { here = system(c); return use('draft_instructions', { notes: 'They wrote from their phone.' }); }, done());
  await t.chat.say('2348099', { address: '2348099', name: 'Admin' }, 'you talk too much');
  await t.settle();
  assert.match(here, /write-instructions: Find out what the admin really wants/);
  assert.equal(t.knowledge.draft()!.notes, 'They wrote from their phone.');
  await t.app.close();
});

test('from conversation to instructions: noted, drafted, shown by code, and in effect only after a yes', async () => {
  const t = await withOwner();
  const HERE = 'interfaces/support-group/instructions.md';
  const was = t.knowledge.read(HERE);
  t.script(use('read_skill', { name: 'write-instructions' }), use('draft_instructions', { notes: 'The lead feels chased. Ask how long is fair.' }),
    use('send_message', { text: 'How long should I give them?', because: 'write-instructions', purpose: 'clarify' }), done());
  await t.ask('you chase the lead too much');
  assert.equal(t.said.at(-1), 'How long should I give them?');

  const results: string[] = [];
  let seen = '';
  t.script(
    (c) => { seen = everything(c); return use('draft_instructions', { edit: [{ path: HERE, old: 'minute', new: 'hour' }] }); },
    (c) => { results.push(lastResult(c)); return use('draft_instructions', { edit: [{ path: HERE, old: '§14 Put it on the issue board, without announcing it. If nothing more is needed to start, give the team a minute,', new: '§14 Put it on the issue board, without announcing it. If nothing more is needed to start, give the team five minutes,' }], assumed: ['Night stays quiet'] }); },
    () => use('finish_draft', { source: t.lastFrom(), accept: true }),
    (c) => { results.push(lastResult(c)); return use('show_draft', {}); },
    () => use('finish_draft', { source: t.lastFrom(), accept: true }),
    (c) => { results.push(lastResult(c)); return done(); });
  await t.ask('5 minutes, yes');
  assert.match(seen, /What you are after/);
  assert.match(newestOf(seen), /Your notes:.*The lead feels chased/);
  assert.match(results[0]!, /found \d+ times, so nothing was saved/);
  assert.match(results[1]!, /haven't seen the draft/);
  assert.match(results[2]!, /said before they saw the draft/);
  assert.match(t.said.at(-1)!, /# Draft[\s\S]*Support group: instruction set[\s\S]*> Put it[^\n]*a minute,[\s\S]*> Put it[^\n]*five minutes,[\s\S]*Night stays quiet[\s\S]*Nothing changes until you accept it/);
  assert.equal(t.knowledge.read(HERE), was);

  let after = '';
  t.script((c) => { seen = newest(c); return use('finish_draft', { source: t.lastFrom(), accept: true }); }, (c) => { results.push(lastResult(c)); return done(); }, (c) => { after = newest(c); return done(); });
  await t.ask('yes, use it');
  assert.match(seen, /They were shown exactly this in m\d+/);
  // The bot was not told about its own draft message as if it were news.
  assert.doesNotMatch(seen, /Nothing changes until you accept/);
  assert.match(results[3]!, /In effect now.*support-group\/instructions\.md/);
  assert.match(t.knowledge.read(HERE)!, /give the team five minutes,/);
  assert.equal(t.knowledge.versions(HERE).length, 2);
  await t.ask('thanks');
  assert.doesNotMatch(after, /instructions_draft/);
  await t.app.close();
});
const newestOf = (all: string) => all.slice(all.lastIndexOf('<instructions_draft>'));

test('the advice reaches the AI, and a draft can be thrown away', async () => {
  const t = await withOwner();
  const results: string[] = [];
  t.script(use('draft_instructions', { write: [{ path: 'interfaces/choir/rules.md', text: `Sing when @${t.p.tunde} sings. ${'La '.repeat(70)}` }] }), (c) => { results.push(lastResult(c)); return use('open', { id: 'draft' }); }, (c) => { results.push(lastResult(c)); return done(); });
  await t.ask('we have a choir');
  assert.match(results[0]!, /names someone by their ID.*is long for a rule.*no interface \\"choir\\" yet/);
  assert.match(results[1]!, /=== interfaces\/choir\/rules\.md ===.*Sing/);
  t.script(() => use('finish_draft', { source: t.lastFrom(), accept: false }), done());
  await t.ask('forget it');
  assert.equal(t.knowledge.draft(), undefined);
  assert.equal(t.knowledge.read('interfaces/choir/rules.md'), undefined);
  await t.app.close();
});

test('the skill stays readable across a long conversation, and the draft survives when that is shortened', async () => {
  const t = await withOwner(3_000);
  t.script(use('read_skill', { name: 'write-instructions' }), use('draft_instructions', { notes: 'Settled: they want calm.' }), use('send_message', { text: 'What went wrong last time?', because: 'write-instructions', purpose: 'clarify' }), done(), done('Short notes.'));
  await t.ask(`let us start. ${'It is a long story. '.repeat(500)}`);
  let seen = '';
  for (let i = 0; i < 4; i++) {
    t.script((c) => { seen = everything(c); return use('send_message', { text: 'Go on.', because: 'write-instructions', purpose: 'clarify' }); }, done(), done('Short notes.'));
    await t.ask(`more. ${'And then this happened. '.repeat(500)}`);
  }
  assert.doesNotMatch(seen, /# What you are after/);
  assert.match(newestOf(seen), /read it again before going on.*Settled: they want calm/);
  await t.app.close();
});

test('the admin\'s own words behind an action are kept, and a correction shows when learning would change nothing', async () => {
  const t = await withOwner();
  const HERE = 'interfaces/support-group/instructions.md';
  t.script(use('create_issue', { source: 'm1', because: 'R6', title: 'No camp ID', description: 'Paid on Friday, but no camp ID came.', labels: ['Missing camp ID'] }), use('send_message', { text: `@${t.p.lead} who should handle #1?`, because: '§14, R6', reply_to: 'm1', about: [1], purpose: 'ask_who_handles' }), done('Asked at once (§14).'));
  await t.chat.say('g-support', ada, 'I paid but no camp ID');
  await t.settle();

  // A team member corrects it in a group. Their word is learned, and the AI is told that the written words still come first.
  const results: string[] = [];
  t.script(use('learn', { where: 'playbook:missing_camp_id', source: 'm3', risky: false, tell: 'I will wait longer before I tag the lead.', add: [{ kind: 'when', text: 'Paid, no ID' }, { kind: 'avoid', text: 'Tagging the lead at once' }] }),
    (c) => { results.push(lastResult(c)); return use('tell_admin', { words: '§99', problem: 'x' }); },
    (c) => { results.push(lastResult(c)); return use('tell_admin', { words: '§14', problem: 'Tunde says I tag the lead too early.' }); }, done());
  t.people.link(t.p.admin, { platform: 'whatsapp', address: '2348099' });
  t.app.interfaces.register({ project: t.project, adapter: 'fake', kind: 'direct', chat: '2348099', name: 'My chat' });
  await t.chat.say('g-team', tunde, 'you tagged the lead too early for #1');
  await t.settle();
  assert.match(results[0]!, /rested on what the admin wrote: §14 .*Put it on the issue board.*Support group: instruction set.*Every problem someone brings.*use tell_admin/);
  assert.match(results[1]!, /no paragraph or rule marked/);
  const toAdmin = t.chat.sent.filter((s) => s.chat === '2348099').map((s) => s.message.text);
  assert.equal(toAdmin.length, 1);
  assert.match(toAdmin[0]!, /^About your instructions: Tunde says I tag the lead too early\.\n\nThe words behind it: "Put it on the issue board/);
  assert.ok(!t.inTeam().some((s) => /About your instructions/.test(s)), 'not argued out in front of the team');

  // Asked why later, the record still holds the words as they were then.
  t.knowledge.write(HERE, t.knowledge.read(HERE)!.replace('give the team a minute', 'give the team an hour'), t.admin);
  let record = '';
  t.script(use('my_records', { about: '#1' }), (c) => { record = lastResult(c); return done(); });
  await t.ask('why did you tag the lead at once for #1?');
  assert.match(record, /RESTED ON §14 .*give the team a minute.* and R6 .*Every problem/);
  assert.match(record, /Your note: Asked at once \(§14 .*Put it on the issue board/);
  await t.app.close();
});

test('people never see a paragraph\'s mark, and only the admin sees a rule\'s number', async () => {
  const t = await withOwner();
  const results: string[] = [];
  t.script(use('send_message', { text: 'That is in §14.', because: 'request', purpose: 'answer' }), (c) => { results.push(lastResult(c)); return use('send_message', { chat: 'support-group', text: 'By rule R4 I never ask for a PIN.', because: 'request', purpose: 'inform' }); },
    (c) => { results.push(lastResult(c)); return use('send_message', { text: 'R4 says so.', because: 'request', purpose: 'answer' }); }, done());
  await t.ask('do you ask for PINs?');
  for (const result of results) assert.match(result, /means nothing to people/);
  assert.deepEqual(t.said, ['R4 says so.']);
  assert.deepEqual(t.inSupport(), []);
  // The same letters can mean something of the business's own.
  t.script(use('send_message', { chat: 'support-group', text: 'Your room is R4, see §536 of the contract.', because: 'request', purpose: 'inform' }), done());
  await t.ask('tell them their room');
  assert.deepEqual(t.inSupport(), ['Your room is R4, see §536 of the contract.']);
  await t.app.close();
});

test('what the admin did to a draft by hand is told to the AI', async () => {
  const t = await withOwner();
  t.knowledge.saveDraft({ docs: { 'instructions.md': t.knowledge.read('instructions.md')!.replace('Normal, simple English', 'Pidgin').replace('ask for all the missing names in one message', 'ask for the names') } });
  t.knowledge.leaveOut('instructions.md', 0, t.admin, t.knowledge.draft()!.stamp);
  t.knowledge.write('instructions.md', t.knowledge.read('instructions.md')!.replace('Normal, simple English', 'Plain English'), t.admin);
  let seen = '';
  t.script((c) => { seen = newest(c); return done(); });
  await t.ask('go on');
  assert.match(seen, /took this change out of the draft.*ask for the names/);
  assert.match(seen, /rewrote a paragraph by hand.*Theirs stays: Plain English.*Yours was: Pidgin/);
  await t.app.close();
});
