import type { Knowledge } from '../knowledge/index.ts';
import { sameName, slugOf } from '../shared/names.ts';
import type { Board, Issue } from './api.ts';

/** Issues about these words, for the bot's search, the page's, and finding duplicates: what the board says, then what the bot remembers about each. */
export function findIssues(board: Board, knowledge: Pick<Knowledge, 'searchIssues'>, words: string, limit: number): Issue[] {
  const found = new Map(board.list({ text: words }).map((issue) => [issue.number, issue]));
  for (const number of knowledge.searchIssues(words, limit)) { const issue = found.has(number) ? undefined : board.get(number); if (issue) found.set(number, issue); }
  return [...found.values()].slice(0, limit);
}

/** Words that say what an issue is about. Short ones, such as "the" and "not", are in every title. */
const telling = (title: string) => new Set(slugOf(title).split('_').filter((word) => [...word].length > 3));

/** Issues that look like this one: the same labels, and words of the title in common. No AI is asked, so it can be offered at once. */
export function similarIssues(board: Board, issue: Issue, limit: number): Issue[] {
  const words = telling(issue.title);
  const score = (other: Issue) => 2 * other.labels.filter((l) => issue.labels.some((mine) => sameName(l, mine))).length + [...telling(other.title)].filter((word) => words.has(word)).length;
  return board.list().filter((i) => i.number !== issue.number && i.duplicateOf === null).map((i) => ({ i, score: score(i) })).filter((s) => s.score >= 2)
    .sort((a, b) => b.score - a.score || b.i.number - a.i.number).slice(0, limit).map((s) => s.i);
}
