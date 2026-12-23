import { SquarePen } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useNavigate } from 'react-router';
import { Box } from '@/components/box';
import { StatusMark } from '@/components/marks';
import { Face } from '@/components/person';
import { contains, SearchMenu } from '@/components/search-menu';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { useFound, useReporters } from '@/features/issues/data';
import { useNameOf, useProject } from '@/features/project';
import { numberText } from '@/lib/words';
import { useShell } from './shell';

/** Finds issues by anything in them, and people by name. */
export function SearchBox({ onClose }: { onClose: () => void }) {
  const { id } = useProject();
  const nameOf = useNameOf();
  const { newIssue } = useShell();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const words = useDeferredValue(search.trim());
  const { data: found = [], isFetching } = useFound(words);
  const { data: people = [] } = useReporters();
  const go = (to: string) => { onClose(); void navigate(to); };
  const known = words ? people.filter((p) => contains(p.name, words)).slice(0, 5) : [];
  return (
    <Box title="Search" heading="hidden" open onClose={onClose} className="top-[14%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-[640px]">
      <div className="max-md:-m-5 max-md:-mt-3 max-md:min-h-[60dvh]">
        <SearchMenu placeholder="Search issues and people" search={search} onSearch={setSearch} enter="Open" shouldFilter={false} first={!words ? 'new issue' : found[0] ? `issue ${found[0].number}` : known[0] && `person ${known[0].id}`}>
          {words && found.length > 0 && (
            <CommandGroup heading="Issues">
              {found.map((i) => <CommandItem key={i.number} value={`issue ${i.number}`} onSelect={() => go(`/p/${id}/issues/${i.number}`)}><StatusMark status={i.status} /><span className="text-meta text-faint">{numberText(i.number)}</span><span className="truncate">{i.title}</span>{i.found && <span className="max-w-[40%] truncate text-meta text-faint">{i.found}</span>}</CommandItem>)}
            </CommandGroup>
          )}
          {known.length > 0 && <CommandGroup heading="People">{known.map((p) => <CommandItem key={p.id} value={`person ${p.id}`} onSelect={() => go(`/p/${id}?reporter=${encodeURIComponent(p.id ?? p.name)}`)}><Face name={p.name} /><span className="truncate">{nameOf(p)}</span><span className="text-meta text-faint">What they reported</span></CommandItem>)}</CommandGroup>}
          {words && !isFetching && found.length + known.length === 0 && <p className="px-2.5 py-2 text-sm text-muted-foreground">Nothing has “{words}” in it</p>}
          {!words && <CommandGroup heading="Do something"><CommandItem value="new issue" onSelect={() => { onClose(); newIssue(); }}><SquarePen />New issue</CommandItem></CommandGroup>}
        </SearchMenu>
      </div>
    </Box>
  );
}
