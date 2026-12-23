import { Hourglass, UserRound } from 'lucide-react';
import { Link } from 'react-router';
import { StatusMark } from '@/components/marks';
import { Face } from '@/components/person';
import { useNameOf, useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import { usePhone } from '@/hooks/use-phone';
import type { Card, WaitShown } from '@/lib/api';
import { dayInWords, span } from '@/lib/time';
import { cn } from '@/lib/utils';
import { numberText } from '@/lib/words';
import { Assignee } from './issue-card';
import { Group } from './issue-list';

const TIMES = ['Not asked by the assistant', 'Asked once', 'Asked twice'];
export const useAsked = () => { const { timeZone } = useProject(); const now = useNow(); return (wait: WaitShown) => `${TIMES[wait.asked] ?? `Asked ${wait.asked} times`}${wait.lastAsked ? `, ${dayInWords(wait.lastAsked, timeZone, now)}` : ''}`; };
export const Waited = ({ wait }: { wait: WaitShown }) => { const now = useNow(); return <span className={cn('flex shrink-0 items-center gap-1 text-meta', wait.late ? 'text-late' : 'text-muted-foreground')}><Hourglass className="size-3.5" />{span(wait.since, now)}</span>; };

/** What is awaited comes first, because that is what someone looks for here. One line on a computer, three on a phone. */
function Row({ card, wait, to, selected }: { card: Card; wait: WaitShown; to: string; selected: boolean }) {
  const asked = useAsked();
  const phone = usePhone();
  const number = <span className="shrink-0 text-meta text-faint md:w-10">{numberText(card.number)}</span>;
  const link = <Link to={to} className="line-clamp-2 min-w-0 text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset max-md:flex-1 md:line-clamp-1 md:w-[320px]">{wait.what}</Link>;
  if (phone) {
    return (
      <li className="relative flex flex-col gap-0.5 border-b px-4 py-3">
        <div className="flex items-start gap-3">{link}<Waited wait={wait} /></div>
        <div className="flex items-center gap-2"><StatusMark status={card.status} />{number}<span className="truncate text-meta text-muted-foreground">{card.title}</span></div>
        <div className="flex items-center justify-between gap-3"><span className="text-meta text-faint">{asked(wait)}</span><Assignee card={card} faceOnly /></div>
      </li>
    );
  }
  return (
    <li data-selected={selected || undefined} className="relative flex min-h-11 items-center gap-3 px-4 data-selected:bg-accent hover:bg-muted">
      <StatusMark status={card.status} />{number}{link}
      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{card.title}</span>
      <span className="w-52 shrink-0 text-meta text-faint">{asked(wait)}</span>
      <span className="flex w-20 justify-end"><Waited wait={wait} /></span>
      <Assignee card={card} faceOnly />
    </li>
  );
}

/** What everything waits for, by whom it depends on. You come first, then whoever has kept something waiting longest. */
export function WaitingList({ cards, linkTo, selected }: { cards: Card[]; linkTo: (issue: number) => string; selected: number | null }) {
  const { me } = useProject();
  const nameOf = useNameOf();
  const rows = cards.flatMap((card) => card.waiting.map((wait) => ({ card, wait }))).sort((a, b) => a.wait.since.localeCompare(b.wait.since));
  const groups = [...Map.groupBy(rows, ({ wait }) => wait.who.id ?? wait.who.name)].sort(([a], [b]) => Number(b === me.id) - Number(a === me.id));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {groups.map(([key, list]) => {
        const { who } = list[0]!.wait;
        return (
          <Group key={key} mark={who.id ? <Face name={who.name} size="small" /> : <UserRound className="size-4 text-muted-foreground" />} title={nameOf(who)} count={list.length} about={list.every((r) => r.wait.reporter) ? 'reported it' : undefined}>
            <ul>
              {list.map(({ card, wait }) => <Row key={`${card.number} ${wait.name}`} card={card} wait={wait} to={linkTo(card.number)} selected={selected === card.number} />)}
            </ul>
          </Group>
        );
      })}
    </div>
  );
}
