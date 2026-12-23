import { ChevronDown, ChevronsUpDown, Columns3, Ellipsis, Plus, Search } from 'lucide-react';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useMatch, useParams } from 'react-router';
import { AssistantMark } from '@/components/marks';
import { Face } from '@/components/person';
import { Button } from '@/components/ui/button';
import { ProjectProvider, useProject } from '@/features/project';
import { useBoard } from '@/features/issues/data';
import { NewIssueBox } from '@/features/issues/new-issue';
import { usePhone } from '@/hooks/use-phone';
import { cn } from '@/lib/utils';
import { ProjectMark, ProjectMenu } from './project-menu';
import { SearchBox } from './search-box';

/** Opens the box for a new issue from anywhere, with `mine` for one that starts with whoever is signed in. */
const Context = createContext<{ newIssue: (mine?: boolean) => void }>({ newIssue: () => {} });
export const useShell = () => use(Context);

/** The pages of a project that this person may see. Those for setting it up join here as they are built. */
function usePages() {
  const { id, me } = useProject();
  const { pathname } = useLocation();
  const assistant = pathname === `/p/${id}/assistant`;
  return [
    { name: 'Issues', to: `/p/${id}`, here: !assistant, mark: <Columns3 /> },
    ...(me.admin ? [{ name: 'Assistant', to: `/p/${id}/assistant`, here: assistant, mark: <AssistantMark /> }] : []),
  ];
}
function Menu() {
  const pages = usePages();
  const { data } = useBoard();
  return (
    <nav aria-label="Pages" className="flex flex-col gap-0.5">
      {pages.map(({ name, to, here, mark }) => (
        <Link key={name} to={to} aria-current={here ? 'page' : undefined} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 aria-[current]:bg-accent aria-[current]:font-medium aria-[current]:text-foreground [&>svg]:size-4">
          {mark}<span className="flex-1">{name}</span>{name === 'Issues' && <span className="text-meta font-normal text-faint">{data?.counts.open || ''}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** The same pages at the bottom of a phone. Someone with only one page to see needs no bar. */
function BottomBar() {
  const pages = usePages();
  if (pages.length < 2) return null;
  return (
    <nav aria-label="Pages" className="flex shrink-0 border-t bg-background pb-[env(safe-area-inset-bottom)]">
      {pages.map(({ name, to, here, mark }) => <Link key={name} to={to} aria-current={here ? 'page' : undefined} className="flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset aria-[current]:text-foreground [&>svg]:size-5">{mark}{name}</Link>)}
    </nav>
  );
}

function SideMenu({ onSearch }: { onSearch: () => void }) {
  const { name, me } = useProject();
  const row = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 aria-expanded:bg-muted';
  return (
    <div className="flex w-[232px] shrink-0 flex-col gap-0.5 p-3">
      <ProjectMenu trigger={<button type="button" className={row}><ProjectMark name={name} current /><span className="flex-1 truncate text-sm font-semibold">{name}</span><ChevronsUpDown className="size-3.5 text-muted-foreground" /></button>} />
      <button type="button" onClick={onSearch} className={cn(row, 'mb-2.5 bg-muted text-faint hover:bg-accent')}><Search className="size-3.5" /><span className="flex-1 truncate text-meta">Search</span><kbd className="font-sans text-xs font-medium">Ctrl K</kbd></button>
      <Menu />
      <span className="flex-1" />
      <ProjectMenu trigger={<button type="button" className={row}><Face name={me.name} /><span className="flex-1 truncate text-sm text-muted-foreground">{me.name}</span><Ellipsis className="size-4 text-muted-foreground" /></button>} />
    </div>
  );
}

function PhoneBar({ onSearch, onNew }: { onSearch: () => void; onNew: () => void }) {
  const { name } = useProject();
  return (
    <div className="flex h-14 shrink-0 items-center gap-1 pr-1 pl-2">
      <ProjectMenu trigger={<button type="button" className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"><ProjectMark name={name} current /><span className="truncate text-sm font-semibold">{name}</span><ChevronDown className="size-4 text-muted-foreground" /></button>} />
      <span className="flex-1" />
      <Button variant="ghost" size="icon" aria-label="Search" onClick={onSearch}><Search className="size-5" /></Button>
      <Button variant="ghost" size="icon" aria-label="New issue" onClick={onNew}><Plus className="size-5" /></Button>
    </div>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const phone = usePhone();
  // An issue fills a phone, with a header of its own.
  const inIssue = useMatch('/p/:project/issues/:number') !== null;
  const onBoard = useMatch('/p/:project') !== null;
  const [creating, setCreating] = useState<{ mine: boolean } | null>(null);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const press = (event: KeyboardEvent) => { if (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); setSearching((now) => !now); } };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);
  const newIssue = (mine = false) => setCreating({ mine });
  return (
    <Context value={{ newIssue }}>
      <div className={cn('flex h-dvh', phone && 'flex-col bg-background')}>
        {phone ? onBoard && <PhoneBar onSearch={() => setSearching(true)} onNew={() => newIssue()} /> : <SideMenu onSearch={() => setSearching(true)} />}
        <main className={cn('min-h-0 min-w-0 flex-1', !phone && 'my-2 mr-2 overflow-hidden rounded-xl border bg-background')}>{children}</main>
        {phone && !inIssue && <BottomBar />}
      </div>
      {creating && <NewIssueBox mine={creating.mine} onClose={() => setCreating(null)} />}
      {searching && <SearchBox onClose={() => setSearching(false)} />}
    </Context>
  );
}

export function Shell() {
  const { project = '' } = useParams();
  return <ProjectProvider key={project} id={project}><Frame><Outlet /></Frame></ProjectProvider>;
}
