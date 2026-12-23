// The parts of an issue that people and the bot both write in: the description, details and what it waits for.
import { Refused } from '../shared/change.ts';
import { blocks } from '../shared/blocks.ts';
import { kept } from '../shared/diff.ts';
import { sameName, slugOf } from '../shared/names.ts';
import type { Detail, Issue, Wait, Written } from './api.ts';
import { isTick, TICK } from './written.ts';

/** Ticking someone off a list isn't rewriting it. */
const plainly = (text: string) => (isTick(text) ? `- ${text.replace(TICK, '')}` : text).replace(/\s+/g, ' ').trim();

/** Paragraphs, and each line of a checklist with whatever is indented under it. Written exactly as it was, because indentation says what belongs to what. */
const unitsOf = (text: string): string[] => blocks(text).flatMap((block) => {
  const units: string[] = [];
  for (const line of block.split('\n')) {
    const starts = isTick(line) || units.length === 0 || (isTick(units.at(-1)!) && !/^\s{2,}/.test(line));
    if (starts) units.push(line); else units[units.length - 1] += `\n${line}`;
  }
  return units;
}).map((unit) => unit.trimEnd()).filter(Boolean);

/** The description after someone wrote it again. What stayed keeps its writer, and the bot must leave people's words in place. */
export function rewritten(before: Written[], text: string, by: string | null, nameOf: (person: string) => string): Written[] {
  const units = unitsOf(text);
  const where = kept(before.map((w) => plainly(w.text)), units.map(plainly));
  if (by === null) {
    const lost = before.find((w, i) => w.by !== null && where[i] === -1);
    if (lost) throw new Refused(`${nameOf(lost.by!)} wrote this in the description, so keep it word for word and add what is new after it: "${lost.text}"`);
  }
  return units.map((unit, i) => {
    const old = before[where.indexOf(i)];
    if (!old) return { text: unit, by };
    // The bot may give a paragraph back with other spacing. Only a tick it set counts, and the rest stays as it was written.
    const tick = unit.match(TICK)?.[2];
    return { text: by !== null ? unit : tick === undefined ? old.text : old.text.replace(/\[( |x|X)\]/, `[${tick}]`), by: old.by };
  });
}

/** One line of a checklist ticked or not. Who wrote it stays. */
export function ticked(written: Written[], line: string, done: boolean): Written[] {
  const same = written.filter((w) => isTick(w.text) && plainly(w.text) === plainly(line));
  if (same.length === 0) throw new Refused('Somebody changed that line meanwhile, so it was not ticked.');
  const is = (w: Written) => w.text.match(TICK)![2] !== ' ';
  const one = same.find((w) => is(w) !== done);
  return written.map((w) => (w === one ? { ...w, text: w.text.replace(/\[( |x|X)\]/, done ? '[x]' : '[ ]') } : w));
}

export const findDetail = (issue: Pick<Issue, 'details'>, label: string): Detail | undefined => issue.details.find((d) => sameName(d.label, label));
type WaitName = Pick<Wait, 'kind' | 'what' | 'who'>;
/** A missing detail is one thing, whoever gives it. Anything else is awaited from someone, so the same words can stand for two people. */
export const waitKey = (w: WaitName) => [w.kind, slugOf(w.what), w.kind === 'detail' ? '' : w.who ?? ''].join('|');
/** How a wait is told apart in the log and by the AI: "Approval, from p4". */
export const waitName = (w: WaitName) => (w.kind === 'detail' || w.who === null ? w.what : `${w.what}, from ${w.who}`);
/** By its words alone, or with who it is awaited from. */
export const findWaits = (waiting: Wait[], words: string): Wait[] => { const exact = waiting.filter((w) => sameName(waitName(w), words)); return exact.length === 1 ? exact : waiting.filter((w) => sameName(w.what, words)); };

/** Everything that can change, one entry for each thing, so the log and undo handle details and waits one at a time. */
export function fieldsOf(issue: Issue): Map<string, unknown> {
  const { number: _n, version: _v, createdAt: _c, updatedAt: _u, interfaceId: _i, source: _s, details, waiting, approval: _a, ...simple } = issue;
  return new Map<string, unknown>([
    ...Object.entries(simple),
    ...details.map((d): [string, unknown] => [`detail:${d.label}`, d]),
    ...waiting.map(({ asked: _asked, lastAsked: _last, ...w }): [string, unknown] => [`waiting:${waitName(w)}`, w]),
  ]);
}

/** Puts one entry back to what it was. */
export function putBack(issue: Issue, field: string, value: unknown): void {
  const [, list, name] = field.match(/^(detail|waiting):([\s\S]*)$/) ?? [];
  if (list === 'detail') {
    const rest = issue.details.filter((d) => d.label !== name);
    issue.details = value ? [...rest, value as Detail] : rest;
  } else if (list === 'waiting') {
    const rest = issue.waiting.filter((w) => waitName(w) !== name);
    issue.waiting = value ? [...rest, { ...(value as Wait), asked: 0, lastAsked: null }] : rest;
  } else Object.assign(issue, { [field]: value });
}
