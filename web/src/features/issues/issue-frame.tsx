import { Ban, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Ellipsis, Flag, Link2, Maximize2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ActionRow } from '@/components/action-row';
import { STATUS } from '@/components/marks';
import { Pop } from '@/components/pop';
import { CouldntLoad, Loading, Message } from '@/components/states';
import { Button, buttonVariants } from '@/components/ui/button';
import { useProject } from '@/features/project';
import { usePhone } from '@/hooks/use-phone';
import { Failed, type Card, type FullIssue } from '@/lib/api';
import { say } from '@/lib/say';
import { lowerFirst, numberText } from '@/lib/words';
import { NoteBox } from './activity';
import { useBoard, useChange, useIssue } from './data';
import { CloseSteps, ResolveBox } from './finish';
import { byAwaited, byPerson, inView, isFinished, sorted } from './order';
import { IssueView } from './issue-view';
import { useDisplay, useView } from './use-view';

const copyLink = (project: string, number: number) => navigator.clipboard.writeText(`${window.location.origin}/p/${project}/issues/${number}`).then(() => say('Link copied'), () => say('The link could not be copied'));

/** What has no place of its own on the page. */
function MoreMenu({ issue }: { issue: FullIssue }) {
  const { id } = useProject();
  const [closing, setClosing] = useState(false);
  const change = useChange();
  return (
    <Pop title="More" align="end" className={closing ? 'w-[354px]' : 'w-[240px]'} onOpenChange={() => setClosing(false)} trigger={<Button variant="ghost" size="icon" aria-label="More"><Ellipsis /></Button>}>
      {(close) => (closing ? <CloseSteps issue={issue} onDone={close} /> : (
        <div className="p-1.5 max-md:px-3">
          <ActionRow autoFocus icon={Link2} onClick={() => { void copyLink(id, issue.number); close(); }}>Copy link</ActionRow>
          <ActionRow icon={Flag} onClick={() => { change.mutate({ number: issue.number, patch: { urgent: !issue.urgent } }); close(); }}>{issue.urgent ? 'Not urgent' : 'Mark urgent'}</ActionRow>
          {!isFinished(issue) && <ActionRow icon={Ban} onClick={() => setClosing(true)}>Close without a fix</ActionRow>}
        </div>
      ))}
    </Pop>
  );
}

/** The issues before and after this one, in the order of the list or column it was opened from. */
function useNeighbours(issue: Pick<Card, 'number' | 'status'> | undefined) {
  const { me } = useProject();
  const { view, query } = useView();
  const [display] = useDisplay();
  const { data } = useBoard(query);
  if (!issue || !data) return null;
  const open = sorted(inView(data.open, view, me.id), display.sort);
  const [list, words] = issue.status === 'resolved' || issue.status === 'closed' ? [data[issue.status].issues, lowerFirst(STATUS[issue.status])]
    : view === 'waiting' ? [[...new Set(byAwaited(open, me.id).flatMap(({ rows }) => rows.map(({ card }) => card)))], 'waiting']
      : view === 'open' && display.layout === 'list' && display.group === 'person' ? [byPerson(open).flatMap(({ cards }) => cards), 'open']
        : [open.filter((c) => c.status === issue.status), lowerFirst(STATUS[issue.status])];
  const at = list.findIndex((c) => c.number === issue.number);
  return at === -1 ? null : { before: list[at - 1]?.number, after: list[at + 1]?.number, words: `${at + 1} of ${list.length} ${words}` };
}

/** One issue with its header, in full or beside the board. */
export function IssueFrame({ number, beside, linkTo, onClose }: { number: number; beside: boolean; linkTo: (issue: number) => string; onClose: () => void }) {
  const { id } = useProject();
  const phone = usePhone();
  const navigate = useNavigate();
  const { search } = useView();
  const { data: issue, error, refetch } = useIssue(number);
  const near = useNeighbours(issue);
  const change = useChange();
  const [resolving, setResolving] = useState(false);
  useEffect(() => { document.title = issue ? `${numberText(issue.number)} ${issue.title}` : 'Issue'; }, [issue]);
  // J and K go to the next and the previous, as in other tools, unless someone is typing.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest('input, textarea, select, [contenteditable], [role="dialog"], [data-slot="command"]')) return;
      const to = event.key === 'j' ? near?.after : event.key === 'k' ? near?.before : undefined;
      if (to !== undefined) void navigate(linkTo(to));
      if (event.key === 'Escape' && beside) onClose();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [near, navigate, linkTo, beside, onClose]);

  const step = (to: number | undefined, words: string, Icon: typeof ChevronUp) => (to === undefined ? <Button variant="ghost" size="icon" disabled aria-label={words}><Icon /></Button> : <Link to={linkTo(to)} aria-label={words} className={buttonVariants({ variant: 'ghost', size: 'icon' })}><Icon /></Link>);
  const iconLink = buttonVariants({ variant: 'ghost', size: 'icon' });
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-[52px] shrink-0 items-center gap-1 pr-3 pl-5 max-md:h-14 max-md:pr-2 max-md:pl-1">
        {phone ? <Link to={`/p/${id}${search()}`} aria-label="Back to all issues" className={iconLink}><ChevronLeft className="size-5" /></Link>
          : !beside && <><Link to={`/p/${id}${search()}`} className="rounded-sm text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60">Issues</Link><ChevronRight className="mx-1 size-3.5 text-muted-foreground" /></>}
        <span className="text-sm font-medium">{numberText(number)}</span>
        {!phone && near && <span className="ml-2 flex items-center">{step(near.before, 'Previous issue', ChevronUp)}{step(near.after, 'Next issue', ChevronDown)}{!beside && <span className="pl-1 text-meta text-faint">{near.words}</span>}</span>}
        <span className="flex-1" />
        {!phone && !beside && <Button variant="ghost" size="icon" aria-label="Copy link" onClick={() => void copyLink(id, number)}><Link2 /></Button>}
        {issue && <MoreMenu issue={issue} />}
        {beside && <><Link to={`/p/${id}/issues/${number}${search()}`} aria-label="Open in full" className={iconLink}><Maximize2 /></Link><Button variant="ghost" size="icon" aria-label="Close this panel" onClick={onClose}><X /></Button></>}
        {issue && (isFinished(issue)
          ? <Button variant="outline" className="ml-1" disabled={change.isPending} onClick={() => change.mutate({ number, patch: { status: 'new' }, done: `${numberText(number)} is open again` })}>Reopen</Button>
          : <Button className="ml-1" onClick={() => setResolving(true)}>Resolve</Button>)}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {issue ? <IssueView key={issue.number} issue={issue} narrow={beside || phone} linkTo={linkTo} />
          : error instanceof Failed && error.status === 404 ? <Message title={error.message} actions={<Link to={`/p/${id}`} className={buttonVariants({ variant: 'outline' })}>See all issues</Link>} />
          : error ? <CouldntLoad what="this issue" error={error} again={() => void refetch()} /> : <Loading label="Loading the issue" />}
      </div>
      {phone && issue && <NoteBox issue={issue.number} bar />}
      {resolving && issue && <ResolveBox issue={issue} onClose={() => setResolving(false)} />}
    </div>
  );
}
