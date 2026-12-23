// The small facts about an issue, the same on a card, in a list and on its page.
import { Flag, Hourglass, Paperclip } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import type { Card, WaitShown } from '@/lib/api';
import { span } from '@/lib/time';
import { cn } from '@/lib/utils';
import { mainWait } from './order';

export const Urgent = () => <span className="flex shrink-0 items-center gap-1 text-meta text-urgent"><Flag className="size-3.5" />Urgent</span>;

export const useWaitWords = () => { const { me } = useProject(); return (wait: WaitShown) => (wait.who.id !== me.id ? wait.what : wait.kind === 'approval' ? 'Your approval' : 'Your answer'); };

/** What is awaited and for how long. Who must give it is on the issue's page. */
export function Waiting({ card, className }: { card: Pick<Card, 'waiting'>; className?: string }) {
  const now = useNow();
  const words = useWaitWords();
  const wait = mainWait(card);
  if (!wait) return null;
  return (
    <span className={cn('flex min-w-0 items-center gap-1 text-meta', wait.late ? 'text-late' : 'text-muted-foreground', className)}>
      <Hourglass className="size-3.5" />
      <span className="sr-only">Waiting for</span>
      <span className="flex min-w-0 gap-[0.25em]"><span className="truncate">{words(wait)},</span><span className="shrink-0">{span(wait.since, now)}</span></span>
      {card.waiting.length > 1 && <span className="shrink-0 pl-1.5 text-faint">+{card.waiting.length - 1}</span>}
    </span>
  );
}
export const Files = ({ count }: { count: number }) => (count === 0 ? null : <span className="flex shrink-0 items-center gap-1 text-meta text-faint"><Paperclip className="size-3.5" />{count}<span className="sr-only">{count === 1 ? 'file' : 'files'}</span></span>);

/** One label, and how many more there are. */
export const Labels = ({ labels, className }: { labels: string[]; className?: string }) => (labels.length === 0 ? null : (
  <span className={cn('flex min-w-0 items-center gap-1.5', className)} title={labels.join(', ')}>
    <Badge variant="outline" className="block max-w-32 shrink truncate">{labels[0]}</Badge>
    {labels.length > 1 && <span className="text-meta text-faint">+{labels.length - 1}</span>}
  </span>
));
