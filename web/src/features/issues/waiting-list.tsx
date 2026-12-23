import { Hourglass, UserRound } from 'lucide-react';
import { Link } from 'react-router';
import { StatusMark } from '@/components/marks';
import { Face } from '@/components/person';
import { useNameOf, useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import type { Card, WaitShown } from '@/lib/api';
import { dayInWords, span } from '@/lib/time';
import { cn } from '@/lib/utils';
import { numberText } from '@/lib/words';
import { Assignee } from './issue-card';
import { Group } from './issue-list';

const TIMES = ['Not asked by the assistant', 'Asked once', 'Asked twice'];
export const useAsked = () => { const { timeZone } = useProject(); const now = useNow(); return (wait: WaitShown) => `${TIMES[wait.asked] ?? `Asked ${wait.asked} times`}${wait.lastAsked ? `, ${dayInWords(wait.lastAsked, timeZone, now)}` : ''}`; };
export const Waited = ({ wait }: { wait: WaitShown }) => { const now = useNow(); return <span className={cn('flex shrink-0 items-center gap-1 text-meta', wait.late ? 'text-late' : 'text-muted-foreground')}><Hourglass className="size-3.5" />{span(wait.since, now)}</span>; };

/** What everything waits for, by whom it depends on. You come first, then whoever has kept something waiting longest. */
export function WaitingList({ cards, linkTo, selected }: { cards: Card[]; linkTo: (issue: number) => string; selected: number | null }) {
  const { me } = useProject();
  const nameOf = useNameOf();
  const asked = useAsked();
  const rows = cards.flatMap((card) => card.waiting.map((wait) => ({ card, wait }))).sort((a, b) => a.wait.since.localeCompare(b.wait.since));
  const groups = [...Map.groupBy(rows, ({ wait }) => wait.who.id ?? wait.who.name)].sort(([a], [b]) => Number(b === me.id) - Number(a === me.id));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {groups.map(([key, list]) => {
        const { who } = list[0]!.wait;
        return (
          <Group key={key} mark={who.id ? <Face name={who.name} size="small" /> : <UserRound className="size-4 text-muted-foreground" />} title={nameOf(who)} count={list.length} note={list.every((r) => r.wait.reporter) ? <span className="text-meta text-faint">reported it</span> : undefined}>
            <ul>
              {list.map(({ card, wait }) => (
                <li key={`${card.number} ${wait.name}`} data-selected={selected === card.number || undefined} className="relative flex min-h-11 items-center gap-3 px-4 data-selected:bg-accent hover:bg-muted max-md:flex-wrap max-md:gap-x-2 max-md:gap-y-1 max-md:border-b max-md:py-3">
                  <StatusMark status={card.status} className="max-md:hidden" />
                  <span className="w-10 shrink-0 text-meta text-faint">{numberText(card.number)}</span>
                  <Link to={linkTo(card.number)} className="w-[320px] truncate text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset max-md:order-1 max-md:w-full">{wait.what}</Link>
                  <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground max-md:order-2 max-md:basis-full">{card.title}</span>
                  <span className="w-52 shrink-0 text-meta text-faint max-md:order-3 max-md:w-auto max-md:flex-1">{asked(wait)}</span>
                  <span className="flex w-20 justify-end max-md:w-auto max-md:flex-1"><Waited wait={wait} /></span>
                  <span className="max-md:order-4"><Assignee card={card} faceOnly /></span>
                </li>
              ))}
            </ul>
          </Group>
        );
      })}
    </div>
  );
}
