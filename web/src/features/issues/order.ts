import type { Card, WaitShown } from '@/lib/api';

export type Sort = 'pressing' | 'newest' | 'activity';
export const SORTS: Record<Sort, string> = { pressing: 'Most pressing', newest: 'Newest', activity: 'Latest activity' };

/** The wait that matters most: a late one, then the oldest. */
export const mainWait = (card: Pick<Card, 'waiting'>): WaitShown | undefined => [...card.waiting].sort((a, b) => Number(b.late) - Number(a.late) || a.since.localeCompare(b.since))[0];
const newest = (a: Card, b: Card) => b.number - a.number;
/** Urgent first, then what has waited too long with the longest first, then the newest. */
const pressing = (a: Card, b: Card) => {
  if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
  const [x, y] = [mainWait(a), mainWait(b)];
  const [lateA, lateB] = [x?.late ? x.since : undefined, y?.late ? y.since : undefined];
  if (lateA && lateB) return lateA.localeCompare(lateB) || newest(a, b);
  return lateA ? -1 : lateB ? 1 : newest(a, b);
};
export const sorted = (cards: Card[], by: Sort): Card[] => [...cards].sort(by === 'pressing' ? pressing : by === 'newest' ? newest : (a, b) => b.updatedAt.localeCompare(a.updatedAt));
