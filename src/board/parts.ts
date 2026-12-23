// The parts of an issue that people and the bot both write in: the description, details and what it waits for.
import { Refused } from '../shared/change.ts';
import { kept } from '../shared/diff.ts';
import { sameName } from '../shared/names.ts';
import type { Detail, Issue, Wait, Written } from './api.ts';

const TICK = /^\s*[-*] \[( |x|X)\]\s+/;
const isTick = (text: string) => TICK.test(text);
/** Ticking someone off a list isn't rewriting it. */
const plainly = (text: string) => (isTick(text) ? `- ${text.replace(TICK, '')}` : text).replace(/\s+/g, ' ').trim();

const unitsOf = (text: string): string[] => text.replace(/\r/g, '').trim().split(/\n\s*\n/).flatMap((block) => {
  const units: string[] = [];
  for (const line of block.split('\n')) if (isTick(line) || units.length === 0 || isTick(units.at(-1)!)) units.push(line.trim()); else units[units.length - 1] += `\n${line.trimEnd()}`;
  return units;
}).filter(Boolean);

/** The description as one text. */
export const readable = (written: Written[]) => written.map(({ text }, i) => (i === 0 ? '' : isTick(text) && isTick(written[i - 1]!.text) ? '\n' : '\n\n') + text).join('');

/** The description after someone wrote it again. What stayed keeps its writer, and the bot must leave people's words in place. */
export function rewritten(before: Written[], text: string, by: string | null, nameOf: (person: string) => string): Written[] {
  const units = unitsOf(text);
  const where = kept(before.map((w) => plainly(w.text)), units.map(plainly));
  if (by === null) {
    const lost = before.find((w, i) => w.by !== null && where[i] === -1);
    if (lost) throw new Refused(`${nameOf(lost.by!)} wrote this in the description, so keep it word for word and add what is new after it: "${lost.text}"`);
  }
  return units.map((unit, i) => { const old = where.indexOf(i); return { text: unit, by: old === -1 ? by : before[old]!.by }; });
}

export const findDetail = (issue: Pick<Issue, 'details'>, label: string): Detail | undefined => issue.details.find((d) => sameName(d.label, label));
export const findWait = (issue: Pick<Issue, 'waiting'>, what: string): Wait | undefined => issue.waiting.find((w) => sameName(w.what, what));

/** Everything that can change, one entry for each thing, so the log and undo handle details and waits one at a time. */
export function fieldsOf(issue: Issue): Map<string, unknown> {
  const { number: _n, version: _v, createdAt: _c, updatedAt: _u, interfaceId: _i, source: _s, details, waiting, approval: _a, ...simple } = issue;
  return new Map<string, unknown>([
    ...Object.entries(simple),
    ...details.map((d): [string, unknown] => [`detail:${d.label}`, d]),
    ...waiting.map(({ asked: _asked, lastAsked: _last, ...w }): [string, unknown] => [`waiting:${w.what}`, w]),
  ]);
}

/** Puts one entry back to what it was. */
export function putBack(issue: Issue, field: string, value: unknown): void {
  const [, list, name] = field.match(/^(detail|waiting):([\s\S]*)$/) ?? [];
  if (list === 'detail') {
    const rest = issue.details.filter((d) => d.label !== name);
    issue.details = value ? [...rest, value as Detail] : rest;
  } else if (list === 'waiting') {
    const rest = issue.waiting.filter((w) => w.what !== name);
    issue.waiting = value ? [...rest, { ...(value as Wait), asked: 0, lastAsked: null }] : rest;
  } else Object.assign(issue, { [field]: value });
}
