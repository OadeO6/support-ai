import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { changesIn, without } from '../../src/knowledge/draft.ts';
import { advice, docTitle, draftText, knowledgeSchema, notAdded, openKnowledge, sinceSeen } from '../../src/knowledge/index.ts';
import { fit } from '../../src/knowledge/texts.ts';
import type { People, Person } from '../../src/projects/index.ts';
import type { Change } from '../../src/shared/change.ts';
import { openDb } from '../../src/shared/db.ts';

const all: Person[] = [{ id: 'p1', name: 'Admin', team: true, admin: true }, { id: 'p2', name: 'Tunde', team: true }];
const people: People = { get: (id) => all.find((p) => p.id === id), list: () => all };
const admin: Change = { actor: { kind: 'person', personId: 'p1' }, source: 'dashboard' };
const said = (source: string, onWordOf: string): Change => ({ actor: { kind: 'bot' }, source, onWordOf });
const camp = Object.fromEntries((readdirSync('templates/camp', { recursive: true }) as string[]).filter((f) => f.endsWith('.md')).map((f) => [f, readFileSync(`templates/camp/${f}`, 'utf8')]));
const setup = () => { const k = openKnowledge(openDb(':memory:', [knowledgeSchema]), 'camp', people); k.load(camp, admin); return k; };
const nameOf = (slug: string) => ({ 'support-group': 'Support group' })[slug];
const HERE = 'interfaces/support-group/instructions.md';

test('a draft changes nothing until the admin says yes to exactly what they were shown', () => {
  const k = setup();
  const now = k.export();
  k.saveDraft({ docs: { 'instructions.md': 'A choir' }, notes: 'They sing.' });
  assert.deepEqual(k.export(), now);
  assert.throws(() => k.acceptDraft(said('m5', 'p1')), /haven't seen the draft/);
  k.draftShown('m6');
  assert.throws(() => k.acceptDraft(said('m5', 'p1')), /before they saw the draft/);
  assert.throws(() => k.acceptDraft(said('m7', 'p2')), /Only the project admin/);
  assert.throws(() => k.acceptDraft({ actor: { kind: 'bot' }, source: 'm7' }), /Only the project admin/);

  k.saveDraft({ docs: { 'rules.md': 'Never sing flat.' } });
  assert.throws(() => k.acceptDraft(said('m7', 'p1')), /haven't seen the draft/);
  k.draftShown('m8');
  // Notes are the bot's own, so changing them doesn't change what was seen. Something else changing the instructions does.
  k.saveDraft({ notes: 'They sing well.' });
  assert.equal(k.draft()!.shownIn, 'm8');
  k.write('rules.md', `${k.read('rules.md')}\n\nNever shout.`, admin);
  assert.equal(k.draft()!.shownIn, null);
  k.draftShown('m9');
  assert.deepEqual(k.acceptDraft(said('m10', 'p1')), ['instructions.md', 'rules.md']);
  assert.equal(k.read('instructions.md'), 'A choir\n');
  assert.equal(k.versions('instructions.md').length, 2);
  assert.equal(k.draft(), undefined);
  assert.throws(() => k.acceptDraft(said('m11', 'p1')), /nothing in the draft/);
});

test('from a page, only the draft that was on it can be accepted', () => {
  const k = setup();
  k.saveDraft({ docs: { 'instructions.md': 'A choir' } });
  const { stamp } = k.draft()!;
  k.saveDraft({ notes: 'Only a note' });
  assert.equal(k.draft()!.stamp, stamp);
  k.saveDraft({ docs: { 'instructions.md': 'A band' } });
  assert.throws(() => k.acceptDraft(admin, stamp), /changed since this was shown/);
  k.acceptDraft(admin, k.draft()!.stamp);
  assert.equal(k.read('instructions.md'), 'A band\n');
});

test('a draft holds only what is different, can remove a text, and is thrown away only by the admin', () => {
  const k = setup();
  k.saveDraft({ docs: { 'instructions.md': camp['instructions.md']!, 'settings.md': '' } });
  assert.deepEqual(k.draft()!.docs, { 'settings.md': '' });
  k.saveDraft({ docs: { 'settings.md': null }, assumed: ['English'] });
  assert.deepEqual([k.draft()!.docs, k.draft()!.assumed], [{}, ['English']]);
  assert.throws(() => k.saveDraft({ docs: { '../x.md': 'x' } }), /isn't a place/);
  assert.throws(() => k.saveDraft({ docs: { 'settings.md': 'Quiet hours: at night' } }), /can't be "at night"/);
  assert.throws(() => k.dropDraft(said('m1', 'p2')), /Only the project admin/);
  k.dropDraft(admin);
  assert.equal(k.draft(), undefined);
  k.saveDraft({ docs: { 'settings.md': '' } });
  k.acceptDraft(admin);
  assert.equal(k.read('settings.md'), undefined);
});

test('one change can be left out, and the rest stays exactly as shown', () => {
  const k = setup();
  const text = k.read(HERE)!;
  k.saveDraft({ docs: { [HERE]: text.replace('give the team a minute,', 'give the team five minutes,').replace('within 10 minutes', 'within an hour'), 'rules.md': `${k.read('rules.md')}\nNever shout.` } });
  assert.deepEqual(k.draftChanges().map((c) => [c.path, c.index, c.heading]), [['rules.md', 0, null], [HERE, 0, '# When someone brings a problem'], [HERE, 1, '# Who takes it']]);
  const { stamp } = k.draft()!;
  assert.throws(() => k.leaveOut(HERE, 0, said('m1', 'p2'), stamp), /Only the project admin/);
  k.leaveOut(HERE, 0, admin, stamp);
  assert.throws(() => k.leaveOut(HERE, 0, admin, stamp), /changed since this was shown/);
  assert.match(k.draft()!.leftOut[0]!.now[0]!, /five minutes/);
  k.leaveOut('rules.md', 0, admin, k.draft()!.stamp);
  assert.deepEqual(Object.keys(k.draft()!.docs), [HERE]);
  k.acceptDraft(admin, k.draft()!.stamp);
  assert.equal(k.read(HERE), text.replace('within 10 minutes', 'within an hour'));
});

test('a text the admin edits by hand while a draft is open keeps their words, and the draft keeps its other changes', () => {
  const k = setup();
  const text = k.read(HERE)!;
  k.saveDraft({ docs: { [HERE]: text.replace('give the team a minute,', 'give the team five minutes,').replace('within 10 minutes', 'within an hour') } });
  k.write(HERE, `${text.replace('within 10 minutes', 'within 20 minutes').replace('greetings, jokes, prayers', 'greetings and jokes')}\nA new last paragraph.`, admin);
  const draft = k.draft()!;
  assert.deepEqual(k.draftChanges().map((c) => c.now[0]!.includes('five minutes')), [true]);
  assert.match(draft.docs[HERE]!, /within 20 minutes[\s\S]*greetings and jokes[\s\S]*A new last paragraph/);
  assert.deepEqual(draft.clashes.map((c) => [c.path, /20 minutes/.test(c.hand[0]!), /an hour/.test(c.draft[0]!)]), [[HERE, true, true]]);
  k.acceptDraft(admin);
  assert.match(k.read(HERE)!, /five minutes[\s\S]*within 20 minutes[\s\S]*greetings and jokes[\s\S]*A new last paragraph/);
  // Someone who makes the drafted change themselves leaves nothing to draft.
  const rules = k.read('rules.md')!;
  k.saveDraft({ docs: { 'rules.md': `${rules}\nNever shout.` } });
  k.write('rules.md', `${rules}\nNever shout.`, admin);
  assert.deepEqual(k.draft()!.docs, {});
});

test('fitting loses nothing, whatever both sides did', () => {
  assert.deepEqual(fit(['a', 'b', 'c'], ['a', 'B', 'c'], ['a', 'b', 'c', 'd']), { text: ['a', 'B', 'c', 'd'], clashes: [] });
  assert.deepEqual(fit(['a', 'b'], ['A', 'b'], ['a', 'B']), { text: ['A', 'B'], clashes: [] });
  assert.deepEqual(fit(['a'], ['a', 'x'], ['a', 'y']), { text: ['a', 'y', 'x'], clashes: [] });
  assert.deepEqual(fit(['a', 'b'], ['a'], ['a', 'B']), { text: ['a', 'B'], clashes: [{ was: ['b'], hand: ['B'], draft: [] }] });
  assert.deepEqual(fit(['a', 'b'], ['a', 'B'], ['a']), { text: ['a'], clashes: [{ was: ['b'], hand: [], draft: ['B'] }] });
  assert.deepEqual(fit([], ['x'], []), { text: ['x'], clashes: [] });
  assert.deepEqual(fit(['a'], ['a', 'x'], ['a', 'x']), { text: ['a', 'x'], clashes: [] });
  assert.deepEqual(fit(['a', 'b', 'c'], ['x'], ['a', 'b', 'c', 'd']), { text: ['x', 'd'], clashes: [] });
  // Every word of the admin's stays, and every word the draft added is either in the text or in a clash.
  const letters = ['a', 'b', 'c', 'd', 'e']; let seed = 7;
  const random = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const changed = (base: string[], mark: string) => base.flatMap((x) => { const r = random(6); return r === 0 ? [] : r === 1 ? [`${x}${mark}`] : r === 2 ? [x, `new${mark}${random(99)}`] : [x]; });
  for (let i = 0; i < 500; i++) {
    const base = letters.slice(0, 1 + random(5)); const draft = changed(base, 'D'); const hand = changed(base, 'H');
    const { text, clashes } = fit(base, draft, hand);
    for (const word of hand.filter((x) => !base.includes(x))) assert.ok(text.includes(word), `${word} lost: ${JSON.stringify({ base, draft, hand, text })}`);
    for (const word of draft.filter((x) => !base.includes(x))) assert.ok(text.includes(word) || clashes.some((c) => c.draft.includes(word)), `${word} lost: ${JSON.stringify({ base, draft, hand, text })}`);
  }
});

test('what would change is shown in full, with what it was before and where', () => {
  const k = setup();
  const one = k.read(HERE)!.replace('give the team a minute', 'give the team five minutes');
  const shown = draftText({ docs: { 'settings.md': k.read('settings.md')!.replace('10pm to 7am', '9pm to 6am'), [HERE]: one, 'interfaces/choir/instructions.md': '# Who we are\n\nThey sing.', 'rules.md': '' }, assumed: ['They work on Sundays'] }, k.read, nameOf);
  assert.match(shown, /The whole project: settings — changed[\s\S]*Before[\s\S]*> Quiet hours: 10pm to 7am[\s\S]*After[\s\S]*> Quiet hours: 9pm to 6am/);
  assert.match(shown, /Support group: instruction set — changed\s+\*Under "When someone brings a problem"\*[\s\S]*Before[\s\S]*a minute[\s\S]*After[\s\S]*five minutes/);
  assert.doesNotMatch(shown, /Time zone|within 10 minutes/);
  assert.match(shown, /Choir \(not added yet\): instruction set — new\s+## Who we are\s+They sing\./);
  assert.match(shown, /rule set — removed\s+> \*\*R1\*\* Never say/);
  assert.match(shown, /I assumed\s+- They work on Sundays/);
});

test('someone who saw an earlier draft is shown only what is different, unless the instructions themselves changed', () => {
  const k = setup();
  k.saveDraft({ docs: { 'instructions.md': 'We sing.\n\nOn Sundays.', 'rules.md': 'Never shout.' }, assumed: ['English', 'No emojis'] });
  assert.equal(k.draft()!.seen, null);
  k.draftShown('m5');
  k.saveDraft({ docs: { 'instructions.md': 'We sing.\n\nOn Fridays.', 'rules.md': null, [HERE]: 'Singers.' }, assumed: ['English', 'Kemi leads'] });
  const draft = k.draft()!;
  assert.equal(draft.shownIn, null);
  const text = sinceSeen(draft, draft.seen!, k.read, nameOf);
  assert.match(text, /instruction set\s+\*\*Before\*\*\s+> On Sundays\.\s+\*\*After\*\*\s+> On Fridays\./);
  assert.doesNotMatch(text, /We sing|English/);
  assert.match(text, /rule set — left as it is now/);
  assert.match(text, /Support group: instruction set — changed[\s\S]*Singers/);
  assert.match(text, /I also assumed\s+- Kemi leads\s+## No longer assumed\s+- No emojis/);
  k.write('instructions.md', 'Changed on the dashboard', admin);
  assert.equal(k.draft()!.seen, null);
});

test('changes far apart are kept apart, and moved or repeated parts lose nothing', () => {
  const pairs = (before: string, after: string) => changesIn('instructions.md', before, after).map(({ was, now }) => ({ was, now }));
  assert.deepEqual(pairs('a\n\nb\n\nc\n\nd', 'A\n\nb\n\nc\n\nd\n\ne'), [{ was: ['a'], now: ['A'] }, { was: [], now: ['e'] }]);
  assert.deepEqual(pairs('a', 'a'), []);
  assert.deepEqual(pairs('# Head\ntext', '# Head\n\ntext\n'), [], 'only the spacing differs');
  for (const [x, y] of [['a\n\nb\n\na', 'b\n\na\n\nb'], ['', 'a'], ['a\n\na', 'a'], ['# a\n\nb', 'b\n\n# a']] as const) {
    const parts = (t: string) => t.split(/\n+/).filter(Boolean).sort();
    const c = pairs(x, y);
    assert.deepEqual([...parts(x), ...c.flatMap((d) => d.now)].sort(), [...parts(y), ...c.flatMap((d) => d.was)].sort());
    c.forEach((_, i) => assert.notEqual(without('instructions.md', x, y, i), undefined));
    assert.equal(without('instructions.md', x, y, c.length), undefined);
  }
  assert.equal(docTitle('playbooks/missing_camp_id/SKILL.md', nameOf), 'Skill: missing camp id');
});

test('the advice finds what would not work, and is silent about the camp', () => {
  const look = (docs: Record<string, string>) => advice(Object.keys(docs), (path) => docs[path] ?? camp[path]).join('\n');
  assert.equal(look(camp), '');
  assert.match(look({ 'instructions.md': 'Kemi (@p2) leads. See §4.' }), /names someone by their ID[\s\S]*points to a paragraph by its number/);
  assert.match(look({ 'instructions.md': 'word '.repeat(2_000) }), /2000 words/);
  assert.match(look({ 'rules.md': 'word '.repeat(80) }), /is long for a rule/);
  assert.match(look({ 'interfaces/support-group/rules.md': Array.from({ length: 16 }, (_, i) => `Never do ${i}.`).join('\n\n') }), /21 rules apply together/);
  assert.equal(look({ 'rules.md': '**R4** Never do it.' }), '');
  assert.deepEqual(notAdded(['rules.md', 'interfaces/choir/rules.md', 'interfaces/choir/instructions.md', 'interfaces/team-group/instructions.md'], ['support-group', 'team-group']), ['choir']);
});
