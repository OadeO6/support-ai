import { useDraggable } from '@dnd-kit/react';
import { Link } from 'react-router';
import { Face, NoFace } from '@/components/person';
import { useNameOf, useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import type { Card } from '@/lib/api';
import { ago, dayOf } from '@/lib/time';
import { cn } from '@/lib/utils';
import { firstName, numberText } from '@/lib/words';
import { AssignIssue } from './assign-menu';
import { Files, Labels, Urgent, Waiting } from './facts';

export const isFinished = (card: Pick<Card, 'status'>) => card.status === 'resolved' || card.status === 'closed';
/** When it came, or once it is finished, the day that happened. */
export function Age({ card, className }: { card: Card; className?: string }) {
  const { timeZone } = useProject();
  const now = useNow();
  const at = isFinished(card) ? card.updatedAt : card.createdAt;
  return <time dateTime={at} className={cn('shrink-0 text-meta text-faint', className)}>{isFinished(card) ? dayOf(at, timeZone, now) : ago(at, timeZone, now)}</time>;
}

/** Who has it. On an open issue it is a button that opens the assign menu. */
export function Assignee({ card, open, onOpenChange, escape, faceOnly = false }: { card: Card; open?: boolean; onOpenChange?: (open: boolean) => void; /** What Escape does in the menu. */ escape?: string | undefined; faceOnly?: boolean }) {
  const nameOf = useNameOf();
  const { assignee } = card;
  const size = faceOnly ? 'normal' : 'small';
  const who = (
    <>
      {assignee ? <Face name={assignee.name} size={size} /> : <NoFace size={size} />}
      <span className="sr-only">{assignee ? 'Assigned to' : `Assign ${numberText(card.number)}`}</span>
      {assignee ? <span className={faceOnly ? 'sr-only' : 'text-meta text-muted-foreground'}>{faceOnly ? nameOf(assignee) : firstName({ name: nameOf(assignee) })}</span> : !faceOnly && <span aria-hidden className="text-meta text-muted-foreground">Assign</span>}
    </>
  );
  if (isFinished(card)) return assignee && <span className="flex shrink-0 items-center gap-1.5" title={`Fixed by ${assignee.name}`}>{who}</span>;
  return (
    <AssignIssue card={card} align="end" {...(open !== undefined && { open })} {...(onOpenChange && { onOpenChange })} escape={escape}
      trigger={<button type="button" className="relative z-10 -m-1 flex shrink-0 items-center gap-1.5 rounded-md p-1 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 aria-expanded:bg-muted max-md:-my-2.5 max-md:min-h-11">{who}</button>}
    />
  );
}

/** Number and who reported it, the title, then the facts. The same three lines on the board and in a list on a phone. */
export function CardLines({ card, to, assigning, onAssigning, escape }: { card: Card; to: string; assigning?: boolean; onAssigning?: (open: boolean) => void; escape?: string | undefined }) {
  const before = card.waiting.length > 0 || (card.urgent && !isFinished(card));
  return (
    <>
      <div className="flex items-center gap-2 text-meta text-faint">
        <span>{numberText(card.number)}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">{card.reporter.name}</span>
        <Age card={card} />
      </div>
      <h3 className={cn('line-clamp-2 text-sm font-medium', isFinished(card) && 'text-muted-foreground')}>
        {/* The link covers the whole card. What can be pressed on it lies above. */}
        <Link to={to} draggable={false} className="outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-ring/70">{card.title}</Link>
      </h3>
      <div className="flex min-h-5 items-center gap-2.5">
        <div className="flex min-w-0 flex-1 items-center overflow-hidden">
          {card.urgent && !isFinished(card) && <Urgent />}
          <Waiting card={card} className={cn(card.urgent && !isFinished(card) && 'ml-2.5')} />
          {/* They only get the room that is left. What doesn't fit goes to a second line, which is never seen: first the files, then the label. */}
          {!isFinished(card) && <div className={cn('flex h-5 min-w-0 flex-1 flex-wrap items-center gap-x-2.5 overflow-hidden *:h-full max-md:h-6', before && "before:h-full before:w-0 before:content-['']")}><Labels labels={card.labels} className="shrink-0" /><Files count={card.files} /></div>}
        </div>
        <Assignee card={card} {...(assigning !== undefined && { open: assigning })} {...(onAssigning && { onOpenChange: onAssigning })} escape={escape} />
      </div>
    </>
  );
}

/** A card on the board. It can be dragged with a mouse or finger; everything dragging does can also be done with its buttons. */
export function IssueCard({ card, to, selected, assigning, onAssigning, dropped }: { card: Card; to: string; selected: boolean; assigning: boolean; onAssigning: (open: boolean) => void; /** Lies in a column it isn't in yet, until someone is chosen. */ dropped: boolean }) {
  const { ref, isDragging } = useDraggable({ id: card.number, data: { card } });
  return (
    <article ref={ref} data-selected={selected || dropped || undefined} className={cn('relative flex flex-col gap-1.5 rounded-lg border bg-card px-3 py-2.5 select-none data-selected:border-foreground data-selected:ring-1 data-selected:ring-foreground hover:border-input', isDragging && 'z-20 shadow-menu')}>
      <CardLines card={card} to={to} assigning={assigning} onAssigning={onAssigning} escape={dropped ? 'Put it back' : undefined} />
    </article>
  );
}
