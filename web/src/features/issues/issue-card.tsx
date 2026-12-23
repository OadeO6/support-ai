import { useDraggable } from '@dnd-kit/react';
import { Link } from 'react-router';
import { Face, NoFace } from '@/components/person';
import { useNameOf, useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import type { Card } from '@/lib/api';
import { ago, dayOf } from '@/lib/time';
import { cn } from '@/lib/utils';
import { firstName, numberText } from '@/lib/words';
import { AssignMenu } from './assign-menu';
import { useChange } from './data';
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
export function Assignee({ card, open, onOpenChange, faceOnly = false }: { card: Card; open?: boolean; onOpenChange?: (open: boolean) => void; faceOnly?: boolean }) {
  const nameOf = useNameOf();
  const change = useChange();
  const { assignee } = card;
  const size = faceOnly ? 'normal' : 'small';
  const who = (
    <>
      {assignee ? <Face name={assignee.name} size={size} /> : <NoFace size={size} />}
      {!faceOnly && <span className="text-meta text-muted-foreground">{assignee ? firstName({ name: nameOf(assignee) }) : 'Assign'}</span>}
    </>
  );
  if (isFinished(card)) return assignee && <span className="flex shrink-0 items-center gap-1.5" title={`Fixed by ${assignee.name}`}>{who}</span>;
  return (
    <AssignMenu
      placeholder={`Assign ${numberText(card.number)} to...`} labels={card.labels} chosen={assignee ? [assignee.id!] : []} nobody={assignee !== null} align="end"
      {...(open !== undefined && { open })} {...(onOpenChange && { onOpenChange })}
      onChoose={(person) => change.mutate({ number: card.number, patch: { assignee: person }, done: person ? `${numberText(card.number)} assigned` : `Nobody has ${numberText(card.number)} now` })}
      trigger={<button type="button" aria-label={assignee ? `Assigned to ${nameOf(assignee)}. Change` : `Assign ${numberText(card.number)}`} className="relative z-10 -m-1 flex shrink-0 items-center gap-1.5 rounded-md p-1 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 aria-expanded:bg-muted max-md:-my-2.5 max-md:min-h-11">{who}</button>}
    />
  );
}

/** Number and who reported it, the title, then the facts. The same three lines on the board and in a list on a phone. */
export function CardLines({ card, to, assigning, onAssigning }: { card: Card; to: string; assigning?: boolean; onAssigning?: (open: boolean) => void }) {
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
        <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">
          {card.urgent && !isFinished(card) && <Urgent />}
          <Waiting card={card} className="shrink" />
          {!isFinished(card) && <Labels labels={card.labels} className="shrink-0" />}
          {!isFinished(card) && <Files count={card.files} />}
        </div>
        <Assignee card={card} {...(assigning !== undefined && { open: assigning })} {...(onAssigning && { onOpenChange: onAssigning })} />
      </div>
    </>
  );
}

/** A card on the board. It can be dragged with a mouse or finger; everything dragging does can also be done with its buttons. */
export function IssueCard({ card, to, selected, assigning, onAssigning }: { card: Card; to: string; selected: boolean; assigning: boolean; onAssigning: (open: boolean) => void }) {
  const { ref, isDragging } = useDraggable({ id: card.number, data: { card } });
  return (
    <article ref={ref} data-selected={selected || undefined} className={cn('relative flex flex-col gap-1.5 rounded-lg border bg-card px-3 py-2.5 select-none data-selected:border-foreground data-selected:ring-1 data-selected:ring-foreground hover:border-input', isDragging && 'z-20 shadow-menu')}>
      <CardLines card={card} to={to} assigning={assigning} onAssigning={onAssigning} />
    </article>
  );
}
