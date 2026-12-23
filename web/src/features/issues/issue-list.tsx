import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { STATUS, StatusMark, type Status } from '@/components/marks';
import { Face, NoFace } from '@/components/person';
import { Button } from '@/components/ui/button';
import { useNameOf, useProject } from '@/features/project';
import { usePhone } from '@/hooks/use-phone';
import type { Card } from '@/lib/api';
import { cn } from '@/lib/utils';
import { numberText } from '@/lib/words';
import type { BoardData } from './data';
import { Labels, Urgent, Waiting } from './facts';
import { Age, Assignee, CardLines, isFinished } from './issue-card';
import { mainWait, sorted } from './order';
import type { Display } from './use-view';

type LinkTo = (issue: number) => string;
const FIRST = 7;

/** A heading that folds what is under it. */
export function Group({ mark, title, about, count, note, folded = false, children }: { mark: ReactNode; title: string; /** Belongs to the title, so it comes before the count. */ about?: string | undefined; count: number; note?: ReactNode; folded?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!folded);
  return (
    <section>
      <h2 className={cn('sticky top-0 z-20 border-b', open ? 'border-transparent bg-quiet' : 'bg-background')}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-9 w-full items-center gap-2 px-4 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset max-md:min-h-11">
          <ChevronRight className={cn('size-3.5 text-muted-foreground transition-transform max-md:hidden', open && 'rotate-90')} />
          {mark}<span className="text-sm font-semibold">{title}</span>{about && <span className="text-meta text-faint">{about}</span>}<span className="text-meta text-faint">{count}</span>{note}
        </button>
      </h2>
      {open && children}
    </section>
  );
}

/** One line on a computer, the lines of a card on a phone. */
function Row({ card, to, selected }: { card: Card; to: string; selected: boolean }) {
  if (usePhone()) return <li className="relative flex flex-col gap-1.5 border-b px-4 py-3"><CardLines card={card} to={to} /></li>;
  return (
    <li data-selected={selected || undefined} className="relative flex h-10 items-center gap-3 px-4 data-selected:bg-accent hover:bg-muted">
      <StatusMark status={card.status} />
      <span className="w-10 shrink-0 text-meta text-faint">{numberText(card.number)}</span>
      <Link to={to} className={cn('min-w-0 flex-1 truncate text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset', isFinished(card) && 'text-muted-foreground')}>{card.title}</Link>
      {card.urgent && <Urgent />}
      <Waiting card={card} />
      <Labels labels={card.labels} />
      <span className="w-32 shrink-0 truncate text-meta text-muted-foreground">{card.reporter.name}</span>
      <Age card={card} className="w-24 text-right" />
      <span className="flex w-[22px] shrink-0 justify-center"><Assignee card={card} faceOnly /></span>
    </li>
  );
}

function Rows({ cards, linkTo, selected, more }: { cards: Card[]; linkTo: LinkTo; selected: number | null; more?: ReactNode }) {
  const [all, setAll] = useState(false);
  const cut = !all && cards.length > FIRST + 2;
  return (
    <>
      <ul>{(cut ? cards.slice(0, FIRST) : cards).map((card) => <Row key={card.number} card={card} to={linkTo(card.number)} selected={selected === card.number} />)}</ul>
      {(cut || more) && <div className="px-[54px] py-2 max-md:px-4">{cut ? <Button variant="link" size="text" onClick={() => setAll(true)}>Show {cards.length - FIRST} more</Button> : more}</div>}
    </>
  );
}

/** The same issues as on the board, one below the other. */
export function IssueList({ data, open, display, selected, linkTo, onOlder }: { data: BoardData; open: Card[]; display: Display; selected: number | null; linkTo: LinkTo; onOlder: (which: 'resolved' | 'closed') => void }) {
  const { me } = useProject();
  const nameOf = useNameOf();
  const cards = sorted(open, display.sort);
  const finished = (['resolved', 'closed'] as const).filter((s) => display[s]);
  const byStatus = (['new', 'in_progress'] as const).map((status) => ({ status, cards: cards.filter((c) => c.status === status) })).filter((g) => g.cards.length > 0);
  const byPerson = [...Map.groupBy(cards, (c) => c.assignee?.id ?? null)].map(([id, list]) => ({ id, who: list[0]!.assignee, cards: list }))
    .sort((a, b) => Number(a.id !== null) - Number(b.id !== null) || b.cards.length - a.cards.length);
  const late = (list: Card[]) => { const n = list.filter((c) => mainWait(c)?.late).length; return n > 0 ? <span className="text-meta text-late">{n} late</span> : undefined; };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {display.group === 'status' ? byStatus.map(({ status, cards: list }) => (
        <Group key={status} mark={<StatusMark status={status} />} title={STATUS[status]} count={list.length} note={status === 'new' ? <span className="text-meta text-faint">Nobody has these yet</span> : undefined}><Rows cards={list} linkTo={linkTo} selected={selected} /></Group>
      )) : byPerson.map(({ id, who, cards: list }) => (
        <Group key={id ?? 'nobody'} mark={who ? <Face name={who.name} /> : <NoFace />} title={who ? nameOf(who) : 'Nobody'} count={list.length} note={late(list)} folded={byPerson.length > 3 && id !== me.id}><Rows cards={list} linkTo={linkTo} selected={selected} /></Group>
      ))}
      {finished.map((status: Extract<Status, 'resolved' | 'closed'>) => data[status].total > 0 && (
        <Group key={status} mark={<StatusMark status={status} />} title={STATUS[status]} count={data[status].total}>
          <Rows cards={data[status].issues} linkTo={linkTo} selected={selected} more={data[status].issues.length < data[status].total && <Button variant="link" size="text" onClick={() => onOlder(status)}>Show older</Button>} />
        </Group>
      ))}
    </div>
  );
}
