import type { Knowledge } from '../knowledge/index.ts';
import type { Board, Issue } from './api.ts';

/** Issues about these words, for the bot's search, the page's, and finding duplicates: what the board says, then what the bot remembers about each. */
export function findIssues(board: Board, knowledge: Pick<Knowledge, 'searchIssues'>, words: string, limit: number): Issue[] {
  const found = new Map(board.list({ text: words }).map((issue) => [issue.number, issue]));
  for (const number of knowledge.searchIssues(words, limit)) { const issue = found.has(number) ? undefined : board.get(number); if (issue) found.set(number, issue); }
  return [...found.values()].slice(0, limit);
}
