// The admin's texts as code sees them: paragraphs, numbered rules and a few settings. People write freely; nothing here asks for a form.
import { Refused } from '../shared/change.ts';
import { duration, minuteOfDay } from '../shared/time.ts';

/** Blocks between empty lines, in order. A list keeps its items together, except where each item stands alone, as in a rule set. */
export const blocks = (content: string): string[] => content.replace(/\r/g, '').trim().split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
export const isHeading = (block: string) => /^#{1,6} /.test(block) && !block.includes('\n');

/** A heading written directly above its text is still a heading of its own. */
export const paragraphsOf = (content: string): string[] => blocks(content).flatMap((block) => {
  const [first, ...rest] = block.split('\n');
  return isHeading(first!) && rest.length > 0 ? [first!.trim(), ...blocks(rest.join('\n'))] : [block];
});

// ---- Rules. Each paragraph or list item is one, and starts with the number code gave it, such as **R4**.

const NUMBER = /^\*\*R(\d+)\*\*\s*/;
export type RuleText = { number: number | null; text: string };

export function rulesOf(content: string): (RuleText | { heading: string })[] {
  return paragraphsOf(content).flatMap((block): (RuleText | { heading: string })[] => {
    if (isHeading(block)) return [{ heading: block }];
    const lines = block.split('\n');
    const items = lines.every((line) => /^\s*([-*]|\d+[.)]) /.test(line)) ? lines.map((line) => line.replace(/^\s*([-*]|\d+[.)]) /, '')) : [block];
    return items.map((item) => { const [mark, number] = item.match(NUMBER) ?? []; return { number: number ? Number(number) : null, text: item.slice(mark?.length ?? 0).trim() }; }).filter((r) => r.text);
  });
}

/** Gives every rule its number. One is kept only where it already belonged to this text, so a number always means the same rule. */
export function numbered(content: string, belongs: (number: number) => boolean, next: () => number): string {
  const taken = new Set<number>();
  return rulesOf(content).map((rule) => {
    if ('heading' in rule) return rule.heading;
    const number = rule.number !== null && belongs(rule.number) && !taken.has(rule.number) ? rule.number : next();
    taken.add(number);
    return `**R${number}** ${rule.text}`;
  }).join('\n\n');
}

// ---- Settings: the few values code itself obeys. One on each line, as "Quiet hours: 10pm to 7am".

const off = (value: string) => /^(none|off|never|no)$/i.test(value);
const isTime = (value: string) => minuteOfDay(value) !== undefined;
const SETTINGS = {
  time_zone: { name: 'Time zone', example: 'Africa/Lagos', own: true, valid: (v: string) => { try { new Intl.DateTimeFormat('en', { timeZone: v }); return true; } catch { return false; } } },
  quiet_hours: { name: 'Quiet hours', example: '10pm to 7am, or none', own: true, valid: (v: string) => off(v) || v.split(/\s+to\s+|\s*-\s*/).filter(isTime).length === 2 },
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
  return content.split('\n').filter((line) => line.trim()).map((line) => {
    const found = lineOf(line);
    const setting = usable.find((s) => s.name.toLowerCase() === found?.name.toLowerCase());
    if (!found || !setting) throw new Refused(`"${line.trim()}" isn't a setting${forInterface ? ' of one interface' : ''}. There are: ${usable.map((s) => `"${s.name}: ${s.example}"`).join(', ')}.`);
    if (!found.value || !setting.valid(found.value)) throw new Refused(`"${setting.name}" can't be "${found.value}". Write it like "${setting.example}".`);
    return `${setting.name}: ${found.value}`;
  }).join('\n');
}

// ---- Fitting a draft onto a text the admin changed meanwhile

/** For each part of `a`, where it stayed in `b`, or -1. */
function kept(a: string[], b: string[]): number[] {
  const same = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) same[i]![j] = a[i] === b[j] ? same[i + 1]![j + 1]! + 1 : Math.max(same[i + 1]![j]!, same[i]![j + 1]!);
  const found = new Array<number>(a.length).fill(-1);
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) found[i++] = j++;
    else if (same[i + 1]![j]! >= same[i]![j + 1]!) i++; else j++;
  }
  return found;
}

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
    found.push({ was, now, same: false, heading });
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
    if (same) return [];
    // Neighbouring paragraphs that were each changed are separate changes.
    return was.length === now.length ? was.map((_, i) => ({ from: from + i, to: from + i + 1, now: [now[i]!] })) : [{ from, to: at, now }];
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
