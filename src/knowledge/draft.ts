// How a draft of the instructions is shown to the admin, and what is worth pointing out about it. No AI is involved, so what they accept is exactly what they saw.
import type { Draft, Rule } from './api.ts';

/** Rules are written as '**S2 · Name**' and guardrails as '- **G1** Never...'. */
export function findRules(path: string, content: string): Rule[] {
  return [...content.matchAll(/^[>\-\s]*\*\*([A-Z]{1,3}\d+)(?:\s*·\s*([^*]+))?\*\*\s*(.*)$/gm)]
    .map(([, id, name, rest]) => ({ id: id!, name: (name ?? rest ?? '').trim(), path }));
}

/** Paragraphs, with each line of a table or list of guardrails on its own, so a small change shows as one. */
const pieces = (content: string): string[] => content.replace(/\r/g, '').trim().split(/\n\s*\n/).flatMap((block) => {
  const lines = block.split('\n');
  return lines.every((line) => /^\s*(\||[-*] \*\*[A-Z]{1,3}\d+\*\*)/.test(line)) ? lines : [block];
}).map((piece) => piece.trim()).filter(Boolean);

/** What was taken out and put in, in order. Kept pieces are left out, but separate one change from the next. */
export function changes(before: string, after: string): { was: string[]; now: string[] }[] {
  const a = pieces(before); const b = pieces(after);
  const same = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) same[i]![j] = a[i] === b[j] ? same[i + 1]![j + 1]! + 1 : Math.max(same[i + 1]![j]!, same[i]![j + 1]!);
  const found: { was: string[]; now: string[] }[] = [];
  let open: { was: string[]; now: string[] } | undefined;
  const change = () => { if (!open) { open = { was: [], now: [] }; found.push(open); } return open; };
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j]) { open = undefined; i++; j++; }
    else if (j >= b.length || (i < a.length && same[i + 1]![j]! >= same[i]![j + 1]!)) change().was.push(a[i++]!);
    else change().now.push(b[j++]!);
  }
  return found;
}

const cells = (row: string) => row.split('|').slice(1, -1).map((cell) => cell.trim().replaceAll('`', ''));
const readable = (piece: string) => (piece.startsWith('|') ? cells(piece).join(': ') : piece);
const quoted = (parts: string[]) => parts.filter((p) => !/^\|[\s|:-]+\|$/.test(p)).map(readable).join('\n\n').split('\n').map((line) => `> ${line}`.trimEnd()).join('\n');
const NAMES: Record<string, string> = { brief: 'what it is', rules: 'rules', guardrails: 'what must never happen', timings: 'timings', examples: 'examples' };

/** What holds everywhere comes first. */
const inOrder = (a: string, b: string) => Number(a.includes('/')) - Number(b.includes('/')) || a.localeCompare(b);

/** What people call a document, instead of its path. */
export function docTitle(path: string, chatName: (slug: string) => string | undefined): string {
  const [first, second = '', third = ''] = path.replace(/\.md$/, '').split('/');
  if (first === 'interfaces') return `${chatName(second) ?? `${second[0]!.toUpperCase()}${second.slice(1).replaceAll('-', ' ')} (not added yet)`}: ${NAMES[third] ?? third}`;
  if (first === 'playbooks') return `How to handle: ${second.replace(/[_-]/g, ' ')}${third && third !== 'SKILL' ? `, ${third}` : ''}`;
  if (first === 'reference') return `Reference: ${second.replace(/[_-]/g, ' ')}`;
  return `Everywhere: ${NAMES[first!] ?? first}`;
}

const compared = (before: string, after: string) => changes(before, after).map(({ was, now }) => [was.length ? `**Before**\n\n${quoted(was)}` : '', now.length ? `**${was.length ? 'After' : 'Added'}**\n\n${quoted(now)}` : '**Taken out**'].filter(Boolean).join('\n\n')).join('\n\n');

/** For someone who has seen an earlier draft: only what is different since. */
export function sinceSeen(draft: Pick<Draft, 'docs' | 'assumed'>, seen: NonNullable<Draft['seen']>, read: (path: string) => string | undefined, chatName: (slug: string) => string | undefined): string {
  const parts = [...new Set([...Object.keys(draft.docs), ...Object.keys(seen.docs)])].sort(inOrder).flatMap((path) => {
    const now = draft.docs[path]; const then = seen.docs[path];
    if (now === then) return [];
    if (now === undefined) return [`## ${docTitle(path, chatName)} — left as it is now`];
    if (then === undefined || !now || !then) return [draftText({ docs: { [path]: now }, assumed: [] }, read, chatName)];
    return [`## ${docTitle(path, chatName)}\n\n${compared(then, now)}`];
  });
  const more = draft.assumed.filter((a) => !seen.assumed.includes(a));
  const less = seen.assumed.filter((a) => !draft.assumed.includes(a));
  if (more.length > 0) parts.push(`## I also assumed\n\n${more.map((a) => `- ${a}`).join('\n')}`);
  if (less.length > 0) parts.push(`## No longer assumed\n\n${less.map((a) => `- ${a}`).join('\n')}`);
  return parts.join('\n\n');
}

/** Everything that would change, in full. */
export function draftText(draft: Pick<Draft, 'docs' | 'assumed'>, read: (path: string) => string | undefined, chatName: (slug: string) => string | undefined): string {
  const parts = Object.entries(draft.docs).sort(([a], [b]) => inOrder(a, b)).map(([path, content]) => {
    const now = read(path);
    const title = docTitle(path, chatName);
    if (!content) return `## ${title} — removed\n\n${quoted([now ?? ''])}`;
    if (!now) return `## ${title} — new\n\n${content.trim()}`;
    return `## ${title} — changed\n\n${compared(now, content)}`;
  });
  if (draft.assumed.length > 0) parts.push(`## I assumed\n\n${draft.assumed.map((a) => `- ${a}`).join('\n')}`);
  return parts.join('\n\n');
}

/** Chats that are written about but don't exist yet. What is written applies once they are added under that name. */
export const notAdded = (paths: string[], chats: string[]) => [...new Set(paths.flatMap((path) => path.match(/^interfaces\/([^/]+)\//)?.[1] ?? []))].filter((chat) => !chats.includes(chat));

const MOST_RULES = 20;
/** Things to look at again. Advice only: a person may accept a draft that has some. */
export function advice(paths: string[], read: (path: string) => string | undefined, chats: string[]): string[] {
  const found: string[] = [];
  const timing = (name: string, chat?: string) => [chat && read(`interfaces/${chat}/timings.md`), read('timings.md')].some((table) => table?.split('\n').some((row) => cells(row)[0] === name));
  const everywhere = ['guardrails.md', 'rules.md'].flatMap((path) => findRules(path, read(path) ?? ''));
  for (const path of paths.filter((p) => read(p))) {
    const content = read(path)!;
    const chat = path.match(/^interfaces\/([^/]+)\//)?.[1];
    if (/(^|\W)@?[pc]\d+\b/.test(content.replace(/\*\*[^*]+\*\*/g, ''))) found.push(`${path}: it names someone by their ID. Write their name instead.`);
    if (path.endsWith('timings.md') && !content.includes('|')) found.push(`${path}: timings must be a table with a name and a value, or they can't be found.`);
    if (!/(^|\/)(rules|guardrails)\.md$/.test(path)) continue;
    const rules = findRules(path, content);
    if (rules.length === 0) found.push(`${path}: no rule could be recognised. Start each with a line such as "**P1 · Name**".`);
    const others = [...everywhere.filter((r) => r.path !== path), ...(chat ? [] : chats.flatMap((c) => findRules(`interfaces/${c}/rules.md`, read(`interfaces/${c}/rules.md`) ?? '')))];
    for (const [i, rule] of rules.entries()) if (rules.findIndex((r) => r.id === rule.id) < i || others.some((r) => r.id === rule.id)) found.push(`${path}: ${rule.id} is used twice, so nobody can tell which one is meant.`);
    if (path.endsWith('guardrails.md')) continue;
    for (const piece of pieces(content)) {
      const [rule] = findRules(path, piece);
      if (!rule) continue;
      const missing = ['When', 'Do', 'Strength'].filter((part) => !piece.includes(`**${part}:**`));
      if (missing.length) found.push(`${path}: ${rule.id} doesn't say ${missing.map((m) => `"${m}"`).join(' or ')}.`);
      for (const [, name] of piece.matchAll(/`([a-z][a-z0-9_]+)`/g)) if (name!.includes('_') && !timing(name!, chat)) found.push(`${path}: ${rule.id} uses \`${name}\`, which isn't in the timings.`);
    }
    const together = rules.length + (chat ? everywhere.filter((r) => r.path === 'rules.md').length : 0);
    if (together > MOST_RULES) found.push(`${path}: ${together} rules apply together. Above ${MOST_RULES}, each is followed less well. Merge or drop some.`);
  }
  return [...new Set(found)];
}
