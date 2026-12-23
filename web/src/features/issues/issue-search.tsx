import { useDeferredValue, useState } from 'react';
import { StatusMark } from '@/components/marks';
import { SearchMenu } from '@/components/search-menu';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import type { Card, IssueLink } from '@/lib/api';
import { numberText } from '@/lib/words';
import { useFound, useNear } from './data';

const row = (issue: IssueLink, onChoose: (number: number) => void) => (
  <CommandItem key={issue.number} value={String(issue.number)} onSelect={() => onChoose(issue.number)}>
    <StatusMark status={issue.status} /><span className="text-meta text-faint">{numberText(issue.number)}</span><span className="truncate">{issue.title}</span>
  </CommandItem>
);

/** Choosing another issue. Before anything is typed, it offers those by the same person and those that look alike. */
export function IssueSearch({ about, placeholder, enter, without = [], onChoose }: { about: Pick<Card, 'number' | 'reporter'>; placeholder: string; enter: string; without?: number[]; onChoose: (number: number) => void }) {
  const [search, setSearch] = useState('');
  const words = useDeferredValue(search);
  const { data: near } = useNear(about.number);
  const { data: found = [], isFetching } = useFound(words);
  const usable = (list: IssueLink[]) => list.filter((i) => i.number !== about.number && !without.includes(i.number));
  const [theirs, others] = [usable(near?.same ?? []), usable(near?.alike ?? [])];
  return (
    <SearchMenu placeholder={placeholder} search={search} onSearch={setSearch} enter={enter} shouldFilter={false} first={(words.trim() ? usable(found) : [...theirs, ...others])[0]?.number.toString()}>
      {words.trim() ? (
        <CommandGroup>
          {usable(found).map((i) => row(i, onChoose))}
          {!isFetching && usable(found).length === 0 && <p className="px-2.5 py-2 text-sm text-muted-foreground">No issue has “{words.trim()}” in it</p>}
        </CommandGroup>
      ) : (
        <>
          {theirs.length > 0 && <CommandGroup heading={`Also from ${about.reporter.name}`}>{theirs.map((i) => row(i, onChoose))}</CommandGroup>}
          {others.length > 0 && <CommandGroup heading="Looks alike">{others.map((i) => row(i, onChoose))}</CommandGroup>}
          {near && theirs.length + others.length === 0 && <p className="px-2.5 py-2 text-sm text-muted-foreground">Type a word or a number</p>}
        </>
      )}
    </SearchMenu>
  );
}
