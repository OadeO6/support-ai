import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { changes, docTitle } from '../../src/knowledge/draft.ts';
import { advice, draftText, knowledgeSchema, notAdded, openKnowledge, sinceSeen } from '../../src/knowledge/index.ts';
import type { People, Person } from '../../src/projects/index.ts';
import type { Change } from '../../src/shared/change.ts';
import { openDb } from '../../src/shared/db.ts';

const all: Person[] = [{ id: 'p1', name: 'Admin', team: true, admin: true }, { id: 'p2', name: 'Tunde', team: true }];
const people: People = { get: (id) => all.find((p) => p.id === id), list: () => all };
const admin: Change = { actor: { kind: 'person', personId: 'p1' }, source: 'dashboard' };
const said = (source: string, onWordOf: string): Change => ({ actor: { kind: 'bot' }, source, onWordOf });
const camp = Object.fromEntries((readdirSync('templates/camp', { recursive: true }) as string[]).filter((f) => f.endsWith('.md')).map((f) => [f, readFileSync(`templates/camp/${f}`, 'utf8')]));
const setup = () => { const k = openKnowledge(openDb(':memory:', [knowledgeSchema]), 'camp', people); k.load(camp, admin); return k; };
const chatName = (slug: string) => ({ 'support-group': 'Support group' })[slug];

test('a draft changes nothing until the admin says yes to exactly what they were shown', () => {
  const k = setup();
  const now = k.export();
  k.saveDraft({ docs: { 'brief.md': 'A choir' }, notes: 'They sing.' });
  assert.deepEqual(k.export(), now);
  assert.throws(() => k.acceptDraft(said('m5', 'p1')), /haven't seen the draft/);
  k.draftShown('m6');
  assert.throws(() => k.acceptDraft(said('m5', 'p1')), /before they saw the draft/);
  assert.throws(() => k.acceptDraft(said('m7', 'p2')), /Only the project admin/);
  assert.throws(() => k.acceptDraft({ actor: { kind: 'bot' }, source: 'm7' }), /Only the project admin/);

  k.saveDraft({ docs: { 'guardrails.md': '- **G1** Never sing flat.' } });
  assert.throws(() => k.acceptDraft(said('m7', 'p1')), /haven't seen the draft/);
  k.draftShown('m8');
  // Notes are the bot's own, so changing them doesn't change what was seen. Something else changing the instructions does.
  k.saveDraft({ notes: 'They sing well.' });
  assert.equal(k.draft()!.shownIn, 'm8');
  k.write('brief.md', 'Changed on the dashboard', admin);
  assert.equal(k.draft()!.shownIn, null);
  k.draftShown('m9');
  assert.deepEqual(k.acceptDraft(said('m10', 'p1')), ['brief.md', 'guardrails.md']);
  assert.equal(k.read('brief.md'), 'A choir\n');
  assert.equal(k.versions('brief.md').length, 3);
  assert.equal(k.draft(), undefined);
  assert.throws(() => k.acceptDraft(said('m11', 'p1')), /nothing in the draft/);
});

test('a draft holds only what is different, can remove a document, and is thrown away only by the admin', () => {
  const k = setup();
  k.saveDraft({ docs: { 'rules.md': camp['rules.md']!, 'timings.md': '' } });
  assert.deepEqual(k.draft()!.docs, { 'timings.md': '' });
  k.saveDraft({ docs: { 'timings.md': null }, assumed: ['English'] });
  assert.deepEqual([k.draft()!.docs, k.draft()!.assumed], [{}, ['English']]);
  assert.throws(() => k.saveDraft({ docs: { '../x.md': 'x' } }), /isn't a place/);
  assert.throws(() => k.dropDraft(said('m1', 'p2')), /Only the project admin/);
  k.dropDraft(admin);
  assert.equal(k.draft(), undefined);
  k.saveDraft({ docs: { 'timings.md': '' } });
  k.acceptDraft(admin);
  assert.equal(k.read('timings.md'), undefined);
});

test('what would change is shown in full, with what it was before', () => {
  const k = setup();
  const one = k.read('interfaces/support-group/rules.md')!.replace('tag the group lead under', 'tag Kemi under');
  const shown = draftText({ docs: { 'timings.md': k.read('timings.md')!.replace('1 minute', '5 minutes'), 'interfaces/support-group/rules.md': one, 'interfaces/choir/brief.md': 'They sing.', 'guardrails.md': '' }, assumed: ['Quiet hours stay'] }, k.read, chatName);
  assert.match(shown, /Everywhere: timings — changed[\s\S]*Before[\s\S]*> pickup_wait: 1 minute[\s\S]*After[\s\S]*> pickup_wait: 5 minutes/);
  assert.match(shown, /Support group: rules — changed[\s\S]*> \*\*S2 · Ask who will handle it\*\*[\s\S]*tag Kemi under/);
  assert.doesNotMatch(shown, /S3 ·|lead_wait/);
  assert.match(shown, /Choir \(not added yet\): what it is — new\s+They sing\./);
  assert.match(shown, /what must never happen — removed\s+> - \*\*G1\*\* Never say/);
  assert.match(shown, /I assumed\s+- Quiet hours stay/);
});

test('someone who saw an earlier draft is shown only what is different, unless the instructions themselves changed', () => {
  const k = setup();
  k.saveDraft({ docs: { 'brief.md': 'We sing.\n\nOn Sundays.', 'guardrails.md': '- **G1** Never shout.' }, assumed: ['English', 'No emojis'] });
  assert.equal(k.draft()!.seen, null);
  k.draftShown('m5');
  k.saveDraft({ docs: { 'brief.md': 'We sing.\n\nOn Fridays.', 'guardrails.md': null, 'interfaces/support-group/brief.md': 'Singers.' }, assumed: ['English', 'Kemi leads'] });
  const draft = k.draft()!;
  assert.equal(draft.shownIn, null);
  const text = sinceSeen(draft, draft.seen!, k.read, chatName);
  assert.match(text, /what it is\s+\*\*Before\*\*\s+> On Sundays\.\s+\*\*After\*\*\s+> On Fridays\./);
  assert.doesNotMatch(text, /We sing|English/);
  assert.match(text, /what must never happen — left as it is now/);
  assert.match(text, /Support group: what it is — changed[\s\S]*Singers/);
  assert.match(text, /I also assumed\s+- Kemi leads\s+## No longer assumed\s+- No emojis/);
  k.write('brief.md', 'Changed on the dashboard', admin);
  assert.equal(k.draft()!.seen, null);
});

test('changes far apart are kept apart, and moved or repeated parts lose nothing', () => {
  assert.deepEqual(changes('a\n\nb\n\nc\n\nd', 'A\n\nb\n\nc\n\nd\n\ne'), [{ was: ['a'], now: ['A'] }, { was: [], now: ['e'] }]);
  assert.deepEqual(changes('a', 'a'), []);
  for (const [x, y] of [['a\n\nb\n\na', 'b\n\na\n\nb'], ['', 'a'], ['a\n\na', 'a'], ['| x | 1 |\n| y | 2 |', '| x | 1 |\n| z | 3 |\n| y | 2 |']] as const) {
    const parts = (t: string) => t.split(/\n+/).filter(Boolean).sort();
    const c = changes(x, y);
    assert.deepEqual([...parts(x), ...c.flatMap((d) => d.now)].sort(), [...parts(y), ...c.flatMap((d) => d.was)].sort());
  }
  assert.equal(docTitle('playbooks/missing_camp_id/SKILL.md', chatName), 'How to handle: missing camp id');
});

test('the advice finds what would not work, and is silent about the camp', () => {
  const chats = ['support-group', 'team-group', 'lead-chat', 'terminal'];
  const look = (docs: Record<string, string>) => advice(Object.keys(docs), (path) => docs[path] ?? camp[path], chats).join('\n');
  assert.equal(look(camp), '');
  assert.match(look({ 'rules.md': '**P1 · Greet**\n- **Do:** wait `greet_wait`\n\n**P1 · Again**\n- **When:** x\n- **Do:** y\n- **Strength:** must' }), /P1 is used twice[\s\S]*P1 doesn't say "When" or "Strength"[\s\S]*`greet_wait`, which isn't in the timings/);
  assert.match(look({ 'rules.md': 'Be nice to everyone.' }), /no rule could be recognised/);
  assert.deepEqual(notAdded(['rules.md', 'interfaces/choir/rules.md', 'interfaces/choir/brief.md', 'interfaces/team-group/brief.md'], chats), ['choir']);
  assert.match(look({ 'interfaces/team-group/rules.md': '**S1 · Mine**\n- **When:** a\n- **Do:** b\n- **Strength:** must' }), /^$/);
  assert.match(look({ 'interfaces/support-group/rules.md': `${camp['interfaces/support-group/rules.md']}\n\n${[12, 13, 14].map((n) => `**S${n} · More**\n- **When:** a\n- **Do:** b\n- **Strength:** must`).join('\n\n')}` }), /21 rules apply together/);
  assert.match(look({ 'brief.md': 'Kemi (@p2) leads.' }), /names someone by their ID/);
  assert.match(look({ 'timings.md': 'Wait a bit' }), /timings must be a table/);
});
