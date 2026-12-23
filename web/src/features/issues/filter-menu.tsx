import { ChevronRight, CornerUpLeft, FileText, Flag, Hourglass, ListFilter, MessagesSquare, Plus, Stamp, Tag, UserRound, X, type LucideIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { Pop } from '@/components/pop';
import { SearchMenu } from '@/components/search-menu';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command';
import { useProject } from '@/features/project';
import type { Choice } from '@/lib/api';
import { useAssignable, useChoices } from './data';
import type { FilterName, useView } from './use-view';

type ViewState = ReturnType<typeof useView>;
/** One thing to filter by. Without `choices` it is simply on or off. */
type Filter = { name: FilterName; /** Tells the filters by a detail apart. */ key: string; title: string; icon: LucideIcon; choices?: Choice[] };

const NOBODY = 'nobody';
/** Everything there is to filter by in this project, from what its issues hold. Nothing here is decided beforehand. */
function useFilters(wanted: boolean): Filter[] {
  const { me } = useProject();
  const { data } = useChoices(wanted);
  const { data: team = [] } = useAssignable([], wanted);
  if (!data) return [];
  const you = (list: Choice[]) => list.map((c) => (c.value === me.id ? { ...c, name: 'You' } : c));
  return [
    { name: 'label' as const, title: 'Label', icon: Tag, choices: data.labels.map((l) => ({ value: l.label, name: l.label, issues: l.issues })) },
    { name: 'assignee' as const, title: 'Assigned to', icon: UserRound, choices: [{ value: NOBODY, name: 'Nobody', issues: 0 }, ...you(team.map((p) => ({ value: p.id, name: p.name, issues: p.open })))] },
    { name: 'reporter' as const, title: 'Reported by', icon: CornerUpLeft, choices: you(data.reporters) },
    { name: 'waiting' as const, title: 'Waiting for', icon: Hourglass, choices: you(data.waiting) },
    { name: 'interface' as const, title: 'Interface', icon: MessagesSquare, choices: data.interfaces },
    { name: 'urgent' as const, title: 'Urgent', icon: Flag },
    { name: 'approval' as const, title: 'Needs approval', icon: Stamp },
    ...data.details.map((d) => ({ name: 'detail' as const, title: d.label, icon: FileText, choices: d.values.map((v) => ({ ...v, value: `${d.label}=${v.value}` })) })),
  ].filter((f) => !('choices' in f) || (f.choices?.length ?? 0) > 0).map((f) => ({ ...f, key: `${f.name} ${f.title}` }));
}

const isOn = (view: ViewState, filter: Filter, value = '') => view.query[filter.name]?.includes(value) ?? false;

/** First what to filter by, then which. Typing finds a filter by its name or by any of its values. */
export function FilterMenu({ view, trigger }: { view: ViewState; trigger?: ReactElement }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const filters = useFilters(open);
  const filter = filters.find((f) => f.key === chosen);
  const step = (key: string | null) => { setChosen(key); setSearch(''); };

  const pick = (f: Filter, choice: Choice, withName = false) => (
    <CommandItem key={`${f.key} ${choice.value}`} value={`${f.title} ${choice.name} ${choice.value}`} aria-checked={isOn(view, f, choice.value)} onSelect={() => view.toggle(f.name, choice.value)}>
      <Checkbox tabIndex={-1} aria-hidden checked={isOn(view, f, choice.value)} className="pointer-events-none" />
      {withName && <span className="text-meta text-faint">{f.title}</span>}<span className="truncate">{choice.name}</span>
      {choice.issues > 0 && <span className="ml-auto text-meta text-faint">{choice.issues}</span>}
    </CommandItem>
  );
  const root = (f: Filter) => (
    <CommandItem key={f.key} value={f.title} onSelect={() => (f.choices ? step(f.key) : view.toggle(f.name))}>
      <f.icon />{f.title}
      {f.choices ? <ChevronRight className="ml-auto size-3.5!" /> : isOn(view, f) && <span className="ml-auto text-meta text-faint">On</span>}
    </CommandItem>
  );
  return (
    <Pop title="Filter" align="end" className="w-[300px]" open={open} onOpenChange={(next) => { setOpen(next); step(null); }}
      trigger={trigger ?? <Button variant="ghost" className="@max-2xl:size-8 @max-2xl:px-0 max-md:size-11!" aria-label="Filter"><ListFilter /><span className="@max-2xl:hidden">Filter</span></Button>}>
      {() => (
        <SearchMenu key={chosen} placeholder={filter ? `${filter.title} is...` : 'Filter by...'} search={search} onSearch={setSearch}
          onKeyDown={(event) => { if (event.key === 'Backspace' && search === '' && filter) step(null); }}>
          <CommandEmpty>Nothing here is called “{search}”</CommandEmpty>
          {filter?.choices ? <CommandGroup>{filter.choices.map((c) => pick(filter, c))}</CommandGroup> : (
            <>
              <CommandGroup>{filters.filter((f) => f.name !== 'detail').map(root)}</CommandGroup>
              {filters.some((f) => f.name === 'detail') && <CommandGroup heading="Details many issues share">{filters.filter((f) => f.name === 'detail').map(root)}</CommandGroup>}
              {search.trim().length > 1 && <CommandGroup>{filters.flatMap((f) => (f.choices ?? []).slice(0, 50).map((c) => pick(f, c, true)))}</CommandGroup>}
            </>
          )}
        </SearchMenu>
      )}
    </Pop>
  );
}

/** What is filtered by now, each with a way to take it off. */
export function FilterBar({ view }: { view: ViewState }) {
  const filters = useFilters(view.filtered);
  if (!view.filtered) return null;
  const inUse = view.query.detail ?? [];
  // A link can filter by a detail that only few issues have, which the menu doesn't offer.
  const rare = [...new Set(inUse.map((d) => d.split('=')[0]!))].filter((title) => !filters.some((f) => f.name === 'detail' && f.title === title))
    .map((title): Filter => ({ name: 'detail', key: `detail ${title}`, title, icon: FileText, choices: [{ value: title, name: 'Any', issues: 0 }, ...inUse.map((value) => ({ value, name: value.slice(title.length + 1), issues: 0 }))] }));
  const on = [...filters, ...rare].map((filter) => ({ ...filter, values: (view.query[filter.name] ?? []).filter((v) => filter.name !== 'detail' || v === filter.title || v.startsWith(`${filter.title}=`)) })).filter((f) => f.values.length > 0);
  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-5 py-2 max-md:px-4">
      {on.map(({ key, name, title, choices, values }) => {
        // Any of them will do, so one chip says "or".
        const words = choices && values.map((v) => choices.find((c) => c.value === v)?.name ?? v).join(' or ');
        return (
          <span key={key} className="flex h-6 items-center gap-1.5 rounded-full border border-input pr-1 pl-2.5 text-meta max-md:h-9">
            {words === undefined ? <span className="font-medium">{title}</span> : <><span className="text-faint">{title}</span><span className="max-w-64 truncate font-medium" title={words}>{words}</span></>}
            <button type="button" aria-label={`Stop filtering by ${title}`} className="flex size-5 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 max-md:size-9" onClick={() => view.drop(name, values)}><X className="size-3.5" /></button>
          </span>
        );
      })}
      <FilterMenu view={view} trigger={<Button variant="ghost" size="icon" aria-label="Add a filter"><Plus /></Button>} />
      <Button variant="link" size="text" onClick={view.clear}>Clear</Button>
    </div>
  );
}
