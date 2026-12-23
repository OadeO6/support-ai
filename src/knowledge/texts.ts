// The admin's texts as code sees them: paragraphs, numbered rules and a few settings. People write freely; nothing here asks for a form.
import { Refused } from '../shared/change.ts';
import { blocks, FENCE } from '../shared/blocks.ts';
import { kept } from '../shared/diff.ts';
import { duration, minuteOfDay } from '../shared/time.ts';

export const isHeading = (block: string) => /^#{1,6} /.test(block) && !block.includes('\n');

/** A heading written directly above its text is still a heading of its own. */
export const paragraphsOf = (content: string): string[] => blocks(content).flatMap((block) => {
  const [first, ...rest] = block.split('\n');
  return isHeading(first!) && rest.length > 0 ? [first!.trimEnd(), ...blocks(rest.join('\n'))] : [block];
});

// ---- Rules. Each paragraph or list item is one, and starts with the number code gave it, such as **R4**.

const NUMBER = /^\*\*R(\d+)\*\*\s*/;
const ITEM = /^(\s*)(?:[-*+]|\d+[.)]) /;
export type RuleText = { number: number | null; text: string };

/** The items of a list. What is indented under an item belongs to it, so an exception never becomes a rule of its own. */
function itemsOf(block: string): string[] {
  const outer = block.match(ITEM)![1]!.length;
  const items: string[][] = [];
  let inside = 0; let fenced = false;
  for (const line of block.split('\n')) {
    const item = fenced ? null : line.match(ITEM);
    if (item && item[1]!.length <= outer) { inside = item[0].length; items.push([line.slice(inside)]); }
    else items.at(-1)!.push(line.slice(0, inside).trim() ? line.trimStart() : line.slice(inside));
    if (FENCE.test(line)) fenced = !fenced;
  }
  return items.map((lines) => lines.join('\n'));
}

export function rulesOf(content: string): (RuleText | { heading: string })[] {
  const found: ((RuleText & { listed: boolean }) | { heading: string })[] = [];
  for (const block of paragraphsOf(content)) {
    if (isHeading(block)) { found.push({ heading: block }); continue; }
    const last = found.at(-1);
    const listed = ITEM.test(block);
    // "Never:" followed by a list is one rule. Cut apart, its items would say the opposite.
    if (last && 'text' in last && (/^\s{2,}/.test(block) || (listed && !last.listed && last.text.endsWith(':')))) { last.text += `\n\n${block}`; continue; }
    for (const item of listed ? itemsOf(block) : [block]) {
      const [mark, number] = item.trim().match(NUMBER) ?? [];
      const text = item.trim().slice(mark?.length ?? 0).trim();
      if (text) found.push({ number: number ? Number(number) : null, text, listed });
    }
  }
  return found.map((rule) => ('heading' in rule ? rule : { number: rule.number, text: rule.text }));
}

/**
 * Gives every rule its number. One written by hand counts only if `holds` says it belongs to that rule, and a rule that lost
 * its mark gets back the number `known` for its words. Without `next`, a new rule stays without one.
 */
export function numbered(content: string, { holds, known, next }: { holds: (number: number, text: string) => boolean; known: (text: string) => number | undefined; next?: () => number }): string {
  const taken = new Set<number>();
  const take = (number: number | null | undefined) => { if (number === null || number === undefined || taken.has(number)) return undefined; taken.add(number); return number; };
  const rules = rulesOf(content).map((rule) => ('heading' in rule ? rule : { ...rule, keeps: rule.number !== null && holds(rule.number, rule.text) ? take(rule.number) : undefined }));
  return rules.map((rule) => {
    if ('heading' in rule) return rule.heading;
    const number = rule.keeps ?? take(known(rule.text)) ?? next?.();
    return `${number === undefined ? '' : `**R${number}** `}${rule.text}`;
  }).join('\n\n');
}

// ---- Settings: the few values code itself obeys. One on each line, as "Quiet hours: 10pm to 7am".

const off = (value: string) => /^(none|off|never|no)$/i.test(value);
const isTime = (value: string) => minuteOfDay(value) !== undefined;
const isRange = (value: string) => { const ends = value.split(/\s+to\s+|\s*-\s*/); return ends.length === 2 && ends.every(isTime); };
const SETTINGS = {
  time_zone: { name: 'Time zone', example: 'Africa/Lagos', own: true, valid: (v: string) => { try { new Intl.DateTimeFormat('en', { timeZone: v }); return true; } catch { return false; } } },
  quiet_hours: { name: 'Quiet hours', example: '10pm to 7am, or none', own: true, valid: (v: string) => off(v) || isRange(v) },
  look_over: { name: 'Look over open issues', example: 'every 30 minutes, or off', own: false, valid: (v: string) => off(v) || duration(v) !== undefined },
  look_back: { name: 'Look back over the day', example: '10pm, or off', own: false, valid: (v: string) => off(v) || isTime(v) },
  tell_team: { name: 'Tell the team in', example: "an interface's name", own: false, valid: () => true },
  may_agree: { name: 'May agree to risky learning', example: 'the names of team members, besides the admin', own: false, valid: () => true },
} as const;
export type Setting = keyof typeof SETTINGS;
/** What holds when nobody has set anything. */
const DEFAULTS: Partial<Record<Setting, string>> = { look_over: 'every 30 minutes', look_back: '10pm' };

const lineOf = (line: string) => { const [, name, value] = line.match(/^\s*(?:[-*]\s+)?([^:]+):\s*(.*?)\s*$/) ?? []; return name ? { name: name.trim(), value: value! } : undefined; };

export function settingIn(content: string | undefined, setting: Setting): string | undefined {
  for (const line of content?.split('\n') ?? []) {
    const found = lineOf(line);
    if (found && found.name.toLowerCase() === SETTINGS[setting].name.toLowerCase() && found.value) return found.value;
  }
  return undefined;
}
/** Undefined when it is switched off. */
export const settled = (values: (string | undefined)[], setting: Setting): string | undefined => {
  const value = values.find((v) => v !== undefined) ?? DEFAULTS[setting];
  return value === undefined || off(value) ? undefined : value;
};

/** Code obeys these, so a line it can't read is refused at once and doesn't fail quietly later. */
export function checkSettings(content: string, forInterface: boolean): string {
  const usable = Object.values(SETTINGS).filter((s) => !forInterface || s.own);
  const seen = new Set<string>();
  return content.split('\n').filter((line) => line.trim()).map((line) => {
    const found = lineOf(line);
    const setting = usable.find((s) => s.name.toLowerCase() === found?.name.toLowerCase());
    if (!found || !setting) throw new Refused(`"${line.trim()}" isn't a setting${forInterface ? ' of one interface' : ''}. There are: ${usable.map((s) => `"${s.name}: ${s.example}"`).join(', ')}.`);
    if (!found.value || !setting.valid(found.value)) throw new Refused(`"${setting.name}" can't be "${found.value}". Write it like "${setting.example}".`);
    // Code would obey the first and people would believe the other.
    if (seen.has(setting.name)) throw new Refused(`"${setting.name}" is there twice. Keep one.`);
    seen.add(setting.name);
    return `${setting.name}: ${found.value}`;
  }).join('\n');
}
/** Names of interfaces and people that settings point to, for checking whether they exist. */
export const namedIn = (content: string) => ({
  interface: settingIn(content, 'tell_team'),
  people: (settingIn(content, 'may_agree') ?? '').split(/,|\band\b/).map((name) => name.trim()).filter((name) => name && !off(name)),
});

// ---- Fitting a draft onto a text the admin changed meanwhile

export type Step = { was: string[]; now: string[]; same: boolean; heading: string | null };
/** `before` turned into `after`, step by step. Steps that aren't `same` are the changes. */
export function steps(before: string[], after: string[]): Step[] {
  const where = kept(before, after);
  const found: Step[] = [];
  let heading: string | null = null;
  let i = 0; let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && where[i] === j) {
      if (isHeading(before[i]!)) heading = before[i]!;
      found.push({ was: [before[i]!], now: [after[j]!], same: true, heading });
      i++; j++; continue;
    }
    const was: string[] = []; const now: string[] = [];
    while (i < before.length && where[i] === -1) was.push(before[i++]!);
    const until = i < before.length ? where[i]! : after.length;
    while (j < until) now.push(after[j++]!);
    // Neighbouring paragraphs that were each changed are separate changes.
    if (was.length === now.length) for (const [n, text] of was.entries()) found.push({ was: [text], now: [now[n]!], same: false, heading });
    else found.push({ was, now, same: false, heading });
    const last = now.filter(isHeading).at(-1);
    if (last) heading = last;
  }
  return found;
}

export type Clash = { was: string[]; hand: string[]; draft: string[] };
/** `from` up to `to` of the text both started from, and what one side put there instead. */
type Edit = { from: number; to: number; now: string[] };

function edits(base: string[], side: string[]): Edit[] {
  let at = 0;
  return steps(base, side).flatMap(({ was, now, same }) => {
    const from = at;
    at += was.length;
    return same ? [] : [{ from, to: at, now }];
  });
}
/** Adding something right beside a change is not a clash. Changing the same paragraph is, and so is adding in the middle of what was taken out. */
const overlap = (a: Edit, b: Edit) => a.from < b.to && b.from < a.to && (a.from < a.to || b.from < b.to);
const applied = (base: string[], list: Edit[], from: number, to: number): string[] => {
  const text: string[] = [];
  let at = from;
  for (const edit of list) { text.push(...base.slice(at, edit.from), ...edit.now); at = edit.to; }
  return [...text, ...base.slice(at, to)];
};

/**
 * The draft's changes to `base`, made to what it says now. Where both changed the same paragraph, the admin's own words stay
 * and the draft's are given back, so nobody loses anything without knowing.
 */
export function fit(base: string[], draft: string[], hand: string[]): { text: string[]; clashes: Clash[] } {
  const byHand = edits(base, hand);
  // What the admin already did themselves isn't added a second time. Their new rules have numbers, and the draft's don't yet.
  const plainly = ({ from, to, now }: Edit) => JSON.stringify([from, to, now.map((part) => part.replace(NUMBER, ''))]);
  const already = new Set(byHand.map(plainly));
  const all = [...byHand.map((edit) => ({ edit, by: 'hand' })), ...edits(base, draft).filter((edit) => !already.has(plainly(edit))).map((edit) => ({ edit, by: 'draft' }))]
    .sort((a, b) => a.edit.from - b.edit.from || a.edit.to - b.edit.to);
  const text: string[] = []; const clashes: Clash[] = [];
  let at = 0;
  while (all.length > 0) {
    const group = [all.shift()!];
    const range = { ...group[0]!.edit };
    for (let i = 0; i < all.length;) {
      if (!overlap(range, all[i]!.edit)) { i++; continue; }
      range.to = Math.max(range.to, all[i]!.edit.to);
      group.push(...all.splice(i, 1));
      i = 0;
    }
    text.push(...base.slice(at, range.from));
    at = range.to;
    const side = (by: string) => applied(base, group.filter((g) => g.by === by).map((g) => g.edit), range.from, range.to);
    const [theirs, ours] = [side('hand'), side('draft')];
    if (group.every((g) => g.by === 'draft')) text.push(...ours);
    else text.push(...theirs);
    if (new Set(group.map((g) => g.by)).size > 1 && theirs.join('\n\n') !== ours.join('\n\n')) clashes.push({ was: base.slice(range.from, range.to), hand: theirs, draft: ours });
  }
  return { text: [...text, ...base.slice(at)], clashes };
}

/** The same for settings, where a line is found by its name and its place means nothing. */
export function fitSettings(base: string[], draft: string[], hand: string[]): { text: string[]; clashes: Clash[] } {
  const nameIn = (line: string) => lineOf(line)?.name.toLowerCase() ?? line;
  const [was, ours, theirs] = [base, draft, hand].map((lines) => new Map(lines.map((line) => [nameIn(line), line]))) as [Map<string, string>, Map<string, string>, Map<string, string>];
  const clashes: Clash[] = [];
  const list = (line: string | undefined) => (line === undefined ? [] : [line]);
  const text = [...new Set([...theirs.keys(), ...ours.keys()])].flatMap((name) => {
    const [before, mine, own] = [was.get(name), ours.get(name), theirs.get(name)];
    if (mine === before || mine === own) return list(own);
    if (own === before) return list(mine);
    clashes.push({ was: list(before), hand: list(own), draft: list(mine) });
    return list(own);
  });
  return { text, clashes };
}
