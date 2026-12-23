import { ListFilter } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { AssistantMark } from '@/components/marks';
import { CouldntLoad, Loading, Message, OutOfDate } from '@/components/states';
import { Button } from '@/components/ui/button';
import { useProject } from '@/features/project';
import { useShell } from '@/features/shell/shell';
import { usePhone } from '@/hooks/use-phone';
import { cn } from '@/lib/utils';
import { Board } from './board';
import { THIS_WEEK, useBoard } from './data';
import { DisplayMenu } from './display-menu';
import { FilterBar, FilterMenu } from './filter-menu';
import { IssueFrame } from './issue-frame';
import { IssueList } from './issue-list';
import { useDisplay, useView, type View } from './use-view';
import { WaitingList } from './waiting-list';

const VIEWS: Record<View, { words: string; empty: string }> = {
  open: { words: 'Open', empty: 'Nothing is open' }, mine: { words: 'Mine', empty: 'You have no open issues' }, waiting: { words: 'Waiting', empty: 'Nothing is waiting for anyone' },
};
const MORE = 20;

/** Takes the focus when it opens, so the keyboard goes on inside it, and gives it back when it closes. */
const beside = (panel: HTMLElement | null) => {
  const opener = document.activeElement;
  panel?.focus({ preventScroll: true });
  return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
};

export function IssuesPage() {
  const { id, me, connected } = useProject();
  const phone = usePhone();
  const navigate = useNavigate();
  const view = useView();
  const [display] = useDisplay();
  const { newIssue } = useShell();
  const [older, setOlder] = useState(THIS_WEEK);
  const { data, error, refetch } = useBoard(view.query, older);
  useEffect(() => { document.title = 'Issues'; }, []);
  const search = view.search();
  const linkTo = useCallback((number: number) => (phone ? `/p/${id}/issues/${number}${search}` : `?${new URLSearchParams([...new URLSearchParams(search), ['issue', String(number)]])}`), [id, phone, search]);
  const { show } = view;
  const close = useCallback(() => show(null), [show]);
  // A link to an issue beside the board opens it in full where there is no beside.
  useEffect(() => { if (phone && view.open) void navigate(`/p/${id}/issues/${view.open}${search}`, { replace: true }); }, [phone, view.open, id, search, navigate]);

  const open = data?.open.filter((c) => (view.view === 'mine' ? c.assignee?.id === me.id || c.helpers.some((h) => h.id === me.id) : view.view === 'waiting' ? c.waiting.length > 0 : true)) ?? [];
  const nothing = data && data.counts.open + data.resolved.total + data.closed.total === 0;
  const onOlder = (which: 'resolved' | 'closed') => setOlder((now) => ({ ...now, [which]: (data?.[which].issues.length ?? 0) + MORE }));

  const content = () => {
    if (!data) return error ? <CouldntLoad what="the issues" error={error} again={() => void refetch()} /> : <Loading label="Loading the issues" />;
    if (nothing && !view.filtered) return <Message mark={<AssistantMark className="size-9" />} title="Nothing here yet" actions={<Button onClick={() => newIssue()}>New issue</Button>}>When someone brings a problem in one of your interfaces, the assistant opens an issue for it here. You can also add one yourself.</Message>;
    if (view.filtered && nothing) return <Message title="No issues match these filters" actions={<Button variant="outline" onClick={view.clear}>Clear filters</Button>} />;
    if (view.view !== 'open' && open.length === 0) return <Message title={VIEWS[view.view as View].empty} />;
    if (view.view === 'waiting') return <WaitingList cards={open} linkTo={linkTo} selected={view.open} />;
    // Someone's own issues don't need the columns of everybody else's finished ones.
    const shown = view.view === 'mine' ? { ...display, layout: 'list' as const, group: 'status' as const, resolved: false, closed: false } : display;
    if (shown.layout === 'board') return <Board data={data} open={open} display={shown} selected={view.open} linkTo={linkTo} onNew={newIssue} onOlder={onOlder} />;
    if (open.length === 0 && !shown.resolved && !shown.closed) return <Message title={VIEWS.open.empty} />;
    return <IssueList data={data} open={open} display={shown} selected={view.open} linkTo={linkTo} onOlder={onOlder} />;
  };
  const board = view.view === 'open' && display.layout === 'board';
  return (
    <div className={cn('relative flex h-full min-h-0 flex-col', board && 'bg-quiet')}>
      <header className="flex h-[52px] shrink-0 items-center gap-2 pr-3 pl-5 max-md:h-auto max-md:gap-1 max-md:border-b max-md:px-2 max-md:py-1">
        <h1 className="mr-1 text-title font-semibold max-md:sr-only">Issues</h1>
        <nav aria-label="Views" className="flex items-center gap-0.5 max-md:flex-1">
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <button key={v} type="button" aria-current={view.view === v ? 'page' : undefined} onClick={() => view.setView(v)} className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-meta font-medium text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 aria-[current]:bg-accent aria-[current]:text-foreground max-md:min-h-11 max-md:px-3.5">
              {VIEWS[v].words}<span className="font-normal text-faint">{data?.counts[v]}</span>
            </button>
          ))}
        </nav>
        <span className="flex-1 max-md:hidden" />
        <FilterMenu view={view} {...(phone && { trigger: <Button variant="ghost" size="icon" aria-label="Filter"><ListFilter /></Button> })} />
        {view.view === 'open' && <DisplayMenu />}
        <Button className="ml-1 max-md:hidden" onClick={() => newIssue()}>New issue</Button>
      </header>
      {!connected && <OutOfDate />}
      <FilterBar view={view} />
      {content()}
      {view.open && !phone && (
        <aside ref={beside} tabIndex={-1} aria-label="Issue" className="absolute inset-y-0 right-0 z-30 w-[616px] max-w-full overflow-hidden rounded-xl border border-input bg-background shadow-menu outline-none duration-150 animate-in fade-in-0 slide-in-from-right-4">
          <IssueFrame key={view.open} number={view.open} beside linkTo={linkTo} onClose={close} />
        </aside>
      )}
    </div>
  );
}
