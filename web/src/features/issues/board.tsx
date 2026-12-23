import { Accessibility, PointerActivationConstraints, PointerSensor, PreventSelection } from '@dnd-kit/dom';
import { DragDropProvider, useDroppable } from '@dnd-kit/react';
import { Plus } from 'lucide-react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { STATUS, StatusMark, type Status } from '@/components/marks';
import { Button } from '@/components/ui/button';
import type { Card } from '@/lib/api';
import { cn } from '@/lib/utils';
import { numberText } from '@/lib/words';
import { useAssign, useChange, type BoardData } from './data';
import { CloseBox, ResolveBox } from './finish';
import { IssueCard } from './issue-card';
import { isFinished, sorted } from './order';
import type { Display } from './use-view';

/**
 * A few pixels before a press becomes a drag, so a click still opens the issue. On a touch screen it takes a moment's hold, so the page can be scrolled.
 * The link of a card covers all of it, so a drag may begin on a link, but not on a button.
 */
const sensors = [PointerSensor.configure({
  preventActivation: ({ target }) => target instanceof Element && target.closest('button') !== null,
  activationConstraints: (event) => (event.pointerType === 'touch' ? [new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 })] : [new PointerActivationConstraints.Distance({ value: 5 })]),
})];
/**
 * Without the part that clears every text selection until the card has settled. It would take the cursor out of the box that
 * opens on a drop, and what is typed there would be lost. The cards can't be selected in the first place.
 * And without the part for the keyboard, which makes every card one more stop on the way: its link and its button do the same.
 */
const plugins: ComponentProps<typeof DragDropProvider>['plugins'] = (defaults) => defaults.filter((plugin) => plugin !== PreventSelection && plugin !== Accessibility);
const FIRST = 20;

type Props = { data: BoardData; open: Card[]; display: Display; selected: number | null; linkTo: (issue: number) => string; onNew: (mine: boolean) => void; onOlder: (which: 'resolved' | 'closed') => void };

/** One column for each status. Dropping a card does what its buttons do: it asks who, or what fixed it, and never changes anything by itself that needs an answer. */
export function Board({ data, open, display, selected, linkTo, onNew, onOlder }: Props) {
  const change = useChange();
  const assign = useAssign();
  const [assigning, setAssigning] = useState<number | null>(null);
  // Dropped where only someone's issues are. It stays there while they are chosen, and goes back when nobody is.
  const [dropped, setDropped] = useState<number | null>(null);
  const [finishing, setFinishing] = useState<{ card: Card; as: 'resolved' | 'closed' } | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const closed = display.closed || showClosed;

  const drop = (card: Card, to: Status) => {
    if (card.status === to) return;
    if (to === 'resolved' || to === 'closed') setFinishing({ card, as: to });
    else if (to === 'in_progress' && !card.assignee) { setDropped(card.number); setAssigning(card.number); }
    else if (isFinished(card)) change.mutate({ number: card.number, patch: { status: 'new', ...(to === 'new' && { assignee: null }) }, done: `${numberText(card.number)} is open again` });
    else assign(card, null);
  };
  const cards = (list: Card[]) => list.map((card) => (
    <IssueCard key={card.number} card={card} to={linkTo(card.number)} selected={selected === card.number} assigning={assigning === card.number} dropped={dropped === card.number}
      onAssigning={(now) => { setAssigning(now ? card.number : null); if (!now) setDropped(null); }} />
  ));
  const held = [...open, ...data.resolved.issues, ...data.closed.issues].filter((c) => c.number === dropped);
  const finished = (status: 'resolved' | 'closed') => cards(data[status].issues.filter((c) => c.number !== dropped));
  const column = (status: 'new' | 'in_progress') => [...(status === 'in_progress' ? held : []), ...sorted(open.filter((c) => c.status === status && c.number !== dropped), display.sort)];

  return (
    <DragDropProvider sensors={sensors} plugins={plugins} onDragEnd={({ canceled, operation }) => { const card = operation.source?.data.card as Card | undefined; if (!canceled && card && operation.target) drop(card, operation.target.id as Status); }}>
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto px-4 pb-4">
        <Column status="new" count={column('new').length} note="Nobody has these yet" onAdd={() => onNew(false)}>{cards(column('new'))}</Column>
        <Column status="in_progress" count={column('in_progress').length} onAdd={() => onNew(true)}>{cards(column('in_progress'))}</Column>
        {display.resolved && (
          <Column status="resolved" count={data.resolved.total} note={data.resolved.week > 0 ? `${data.resolved.week} this week` : undefined}
            more={data.resolved.issues.length < data.resolved.total && <Button variant="link" size="text" className="self-start px-1" onClick={() => onOlder('resolved')}>Show older</Button>}>
            {finished('resolved')}
          </Column>
        )}
        {closed ? (
          <Column status="closed" count={data.closed.total} more={data.closed.issues.length < data.closed.total && <Button variant="link" size="text" className="self-start px-1" onClick={() => onOlder('closed')}>Show older</Button>}>
            {finished('closed')}
          </Column>
        ) : <Folded count={data.closed.total} onOpen={() => setShowClosed(true)} />}
      </div>
      {finishing?.as === 'resolved' && <ResolveBox issue={finishing.card} onClose={() => setFinishing(null)} />}
      {finishing?.as === 'closed' && <CloseBox issue={finishing.card} onClose={() => setFinishing(null)} />}
    </DragDropProvider>
  );
}

function Column({ status, count, note, onAdd, more, children }: { status: Status; count: number; note?: string | undefined; onAdd?: () => void; more?: ReactNode; children: ReactNode[] }) {
  const { ref, isDropTarget } = useDroppable({ id: status });
  const [all, setAll] = useState(false);
  const cut = !all && children.length > FIRST + 5;
  return (
    <section ref={ref} aria-label={STATUS[status]} className={cn('flex min-w-[280px] flex-1 flex-col rounded-lg', isDropTarget && 'bg-muted')}>
      <header className="mb-1 flex h-11 shrink-0 items-center gap-2 px-1">
        <StatusMark status={status} />
        <h2 className="text-sm font-semibold">{STATUS[status]}</h2>
        <span className="text-meta text-faint">{count}</span>
        {note && <span className="truncate text-meta text-faint">{note}</span>}
        {onAdd && <Button variant="ghost" size="icon" className="-mr-1 ml-auto" aria-label={`New issue in ${STATUS[status]}`} onClick={onAdd}><Plus /></Button>}
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain rounded-lg">
        {cut ? children.slice(0, FIRST) : children}
        {cut && <Button variant="link" size="text" className="self-start px-1" onClick={() => setAll(true)}>Show {children.length - FIRST} more</Button>}
        {more}
      </div>
    </section>
  );
}

/** Closed issues are out of the way until someone wants them, but a card can still be dropped there. */
function Folded({ count, onOpen }: { count: number; onOpen: () => void }) {
  const { ref, isDropTarget } = useDroppable({ id: 'closed' });
  return (
    <button ref={ref} type="button" onClick={onOpen} className={cn('flex w-9 shrink-0 flex-col items-center gap-2.5 rounded-lg pt-3 text-meta text-faint outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60', isDropTarget && 'bg-muted')}>
      <StatusMark status="closed" /><span className="sr-only">Show</span><span>{count}</span><span className="text-sm font-semibold text-foreground [writing-mode:vertical-rl]">Closed</span>
    </button>
  );
}
