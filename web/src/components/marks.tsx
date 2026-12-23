import marks from '@/assets/marks.svg?url&no-inline';
import { cn } from '@/lib/utils';

/** The design's own signs. Everything else comes from Lucide. They take the colour of the text around them. */
const Mark = ({ name, className }: { name: string; className?: string }) => <svg aria-hidden className={cn('size-4 shrink-0', className)}><use href={`${marks}#${name}`} /></svg>;

export type Status = 'new' | 'in_progress' | 'resolved' | 'closed';
export const STATUS: Record<Status, string> = { new: 'New', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' };
export const StatusMark = ({ status, className }: { status: Status; className?: string }) => <Mark name={`status-${status.replace('_', '-')}`} className={cn('text-muted-foreground [--icon-inside:var(--back-raised)]', className)} />;
export const AssistantMark = ({ className }: { className?: string }) => <Mark name="assistant" className={cn('text-assistant [--icon-inside:var(--assistant-on)]', className)} />;
