// How a draft is shown to the admin, and what is worth pointing out about it. No AI is involved, so what they accept is exactly what they saw.
import type { Draft } from './api.ts';
import { namedIn, paragraphsOf, rulesOf, steps } from './texts.ts';

/** The parts of a document that are compared with each other. Each line of the settings stands alone. */
export const parts = (path: string, content: string): string[] => (
  /(^|\/)settings\.md$/.test(path) ? content.split('\n').map((line) => line.trim()).filter(Boolean)
    : /(^|\/)rules\.md$/.test(path) ? rulesOf(content).map((r) => ('heading' in r ? r.heading : `${r.number ? `**R${r.number}** ` : ''}${r.text}`))
      : paragraphsOf(content));
export const together = (path: string, pieces: string[]) => pieces.join(/(^|\/)settings\.md$/.test(path) ? '\n' : '\n\n');

export type TextChange = { path: string; /** Counted within the document. */ index: number; /** The heading it is under. */ heading: string | null; was: string[]; now: string[] };
export const changesIn = (path: string, before: string, after: string): TextChange[] =>
  steps(parts(path, before), parts(path, after)).filter((s) => !s.same).map(({ was, now, heading }, index) => ({ path, index, heading, was, now }));

/** The document as it would be with one of its changes left out. */
export function without(path: string, before: string, after: string, index: number): string | undefined {
  let n = 0; let found = false;
  const text = steps(parts(path, before), parts(path, after)).flatMap((s) => {
    if (s.same) return s.now;
    if (n++ !== index) return s.now;
    found = true;
    return s.was;
  });
  return found ? together(path, text) : undefined;
}

const quoted = (pieces: string[]) => pieces.join('\n\n').split('\n').map((line) => `> ${line}`.trimEnd()).join('\n');
const KIND: Record<string, string> = { instructions: 'instruction set', rules: 'rule set', settings: 'settings' };

/** What holds everywhere comes first, then the instruction set before its rules. */
const inOrder = (a: string, b: string) => Number(a.includes('/')) - Number(b.includes('/')) || a.localeCompare(b);

/** What people call a document, instead of its path. */
export function docTitle(path: string, nameOf: (slug: string) => string | undefined): string {
  const [first, second = '', third = ''] = path.replace(/\.md$/, '').split('/');
  if (first === 'interfaces') return `${nameOf(second) ?? `${second[0]!.toUpperCase()}${second.slice(1).replaceAll('-', ' ')} (not added yet)`}: ${KIND[third] ?? third}`;
  if (first === 'playbooks') return `Skill: ${second.replace(/[_-]/g, ' ')}${third && third !== 'SKILL' ? `, ${third}` : ''}`;
  if (first === 'reference') return `To look things up: ${second.replace(/[_-]/g, ' ')}`;
  return `The whole project: ${KIND[first!] ?? first}`;
}

const compared = (path: string, before: string, after: string) => {
  let last: string | null = null;
  return changesIn(path, before, after).map(({ was, now, heading }) => {
    const under = heading && heading !== last && !now.includes(heading) ? `*Under "${heading.replace(/^#+ /, '')}"*\n\n` : '';
    last = heading;
    return under + [was.length ? `**Before**\n\n${quoted(was)}` : '', now.length ? `**${was.length ? 'After' : 'Added'}**\n\n${quoted(now)}` : '**Taken out**'].filter(Boolean).join('\n\n');
  }).join('\n\n');
};

/** Where the admin wrote something else by hand meanwhile. They are told, so the drafted words don't disappear in silence. */
const keptTheirs = (clashes: Draft['clashes'], nameOf: (slug: string) => string | undefined) => (clashes.length === 0 ? [] : [`## You changed these yourself, so I left them as you wrote them\n\n${clashes.map((c) => (
  [`*${docTitle(c.path, nameOf)}*`, c.hand.length ? `**Yours, which stays**\n\n${quoted(c.hand)}` : '**You took this out**', c.draft.length ? `**What I had drafted**\n\n${quoted(c.draft)}` : '**I had taken it out**'].join('\n\n'))).join('\n\n')}`]);

/** For someone who has seen an earlier draft: only what is different since. */
export function sinceSeen(draft: Pick<Draft, 'docs' | 'assumed' | 'clashes'>, seen: NonNullable<Draft['seen']>, read: (path: string) => string | undefined, nameOf: (slug: string) => string | undefined): string {
  const found = [...new Set([...Object.keys(draft.docs), ...Object.keys(seen.docs)])].sort(inOrder).flatMap((path) => {
    const now = draft.docs[path]; const then = seen.docs[path];
    if (now === then) return [];
    if (now === undefined) return [`## ${docTitle(path, nameOf)} — left as it is now`];
    if (then === undefined || !now || !then) return [draftText({ docs: { [path]: now }, assumed: [], clashes: [] }, read, nameOf)];
    return [`## ${docTitle(path, nameOf)}\n\n${compared(path, then, now)}`];
  });
  const more = draft.assumed.filter((a) => !seen.assumed.includes(a));
  const less = seen.assumed.filter((a) => !draft.assumed.includes(a));
  if (more.length > 0) found.push(`## I also assumed\n\n${more.map((a) => `- ${a}`).join('\n')}`);
  if (less.length > 0) found.push(`## No longer assumed\n\n${less.map((a) => `- ${a}`).join('\n')}`);
  const known = new Set(seen.clashes.map((c) => JSON.stringify(c)));
  found.push(...keptTheirs(draft.clashes.filter((c) => !known.has(JSON.stringify(c))), nameOf));
  return found.join('\n\n');
}

/** Everything that would change, in full. */
export function draftText(draft: Pick<Draft, 'docs' | 'assumed' | 'clashes'>, read: (path: string) => string | undefined, nameOf: (slug: string) => string | undefined): string {
  const found = Object.entries(draft.docs).sort(([a], [b]) => inOrder(a, b)).map(([path, content]) => {
    const now = read(path);
    const title = docTitle(path, nameOf);
    if (!content) return `## ${title} — removed\n\n${quoted([now?.trim() ?? ''])}`;
    if (!now) return `## ${title} — new\n\n${content.trim().replace(/^#/gm, '##')}`;
    return `## ${title} — changed\n\n${compared(path, now, content)}`;
  });
  if (draft.assumed.length > 0) found.push(`## I assumed\n\n${draft.assumed.map((a) => `- ${a}`).join('\n')}`);
  found.push(...keptTheirs(draft.clashes, nameOf));
  return found.join('\n\n');
}

/** Interfaces that are written about but don't exist yet. What is written applies once they are added under that name. */
export const notAdded = (paths: string[], slugs: string[]) => [...new Set(paths.flatMap((path) => path.match(/^interfaces\/([^/]+)\//)?.[1] ?? []))].filter((slug) => !slugs.includes(slug));

/** Names in the settings that code would look for in vain. */
export function unknownNames(paths: string[], read: (path: string) => string | undefined, interfaces: string[], team: string[]): string[] {
  const has = (names: string[], name: string) => names.some((n) => n.toLowerCase() === name.toLowerCase());
  return paths.filter((path) => /(^|\/)settings\.md$/.test(path)).flatMap((path) => {
    const named = namedIn(read(path) ?? '');
    return [...(named.interface && !has(interfaces, named.interface) ? [`There is no interface called "${named.interface}", so nothing would be told there.`] : []),
      ...named.people.filter((name) => !has(team, name)).map((name) => `Nobody on the team is called "${name}", so they couldn't agree to anything.`)];
  });
}

const MOST_RULES = 20;
const LONG_RULE = 60;
const LONG_TEXT = 1_800;
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
/** Things to look at again. Advice only: a person may accept a draft that has some. */
export function advice(paths: string[], read: (path: string) => string | undefined): string[] {
  const found: string[] = [];
  const rulesAt = (path: string) => rulesOf(read(path) ?? '').flatMap((r) => ('text' in r ? [r.text] : []));
  for (const path of paths.filter((p) => read(p))) {
    const content = read(path)!;
    const slug = path.match(/^interfaces\/([^/]+)\//)?.[1];
    if (/(^|[^\w*])@?[pc]\d+\b/.test(content)) found.push(`${path}: it names someone by their ID. Write their name instead.`);
    if (/§\d/.test(content)) found.push(`${path}: it points to a paragraph by its number, which people never see. Use its words.`);
    if (/(^|\/)instructions\.md$/.test(path) && words(content) > LONG_TEXT) found.push(`${path}: ${words(content)} words. Everything in it is read each time, so take out what changes nothing, and put lists to look things up in under reference/.`);
    if (!/(^|\/)rules\.md$/.test(path)) continue;
    for (const rule of rulesAt(path)) if (words(rule) > LONG_RULE) found.push(`${path}: "${rule.slice(0, 50)}…" is long for a rule. What needs explaining belongs in the instruction set, and the rule can be its core.`);
    const count = rulesAt(path).length + (slug ? rulesAt('rules.md').length : 0);
    if (count > MOST_RULES) found.push(`${path}: ${count} rules apply together. Above ${MOST_RULES}, they are followed less well. Keep what must always or never happen, and move the rest into the instruction set.`);
  }
  return [...new Set(found)];
}
