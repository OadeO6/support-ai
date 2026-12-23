import type { Card, WaitShown } from '@/lib/api';
import type { View } from './use-view';

export const isFinished = (card: Pick<Card, 'status'>) => card.status === 'resolved' || card.status === 'closed';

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

/** The open issues a view shows. */
export const inView = (open: Card[], view: View, me: string): Card[] => open.filter((c) => (view === 'mine' ? c.assignee?.id === me || c.helpers.some((h) => h.id === me) : view === 'waiting' ? c.waiting.length > 0 : true));
/** What everything waits for, by whom it depends on. `me` comes first, then whoever has kept something waiting longest. */
export function byAwaited(cards: Card[], me: string): { who: WaitShown['who']; rows: { card: Card; wait: WaitShown }[] }[] {
  const rows = cards.flatMap((card) => card.waiting.map((wait) => ({ card, wait }))).sort((a, b) => a.wait.since.localeCompare(b.wait.since));
  return [...Map.groupBy(rows, ({ wait }) => wait.who.id ?? wait.who.name).values()].map((list) => ({ who: list[0]!.wait.who, rows: list })).sort((a, b) => Number(b.who.id === me) - Number(a.who.id === me));
}
/** By who has them. Those nobody has come first, then whoever has most. */
export const byPerson = (cards: Card[]) => [...Map.groupBy(cards, (c) => c.assignee?.id ?? null).values()].map((list) => ({ who: list[0]!.assignee, cards: list }))
  .sort((a, b) => Number(a.who !== null) - Number(b.who !== null) || b.cards.length - a.cards.length);
