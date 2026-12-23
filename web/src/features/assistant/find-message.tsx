import { Search } from 'lucide-react';
import { useDeferredValue, useState, type RefObject } from 'react';
import { Pop } from '@/components/pop';
import { SearchMenu } from '@/components/search-menu';
import { Button } from '@/components/ui/button';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import { sayWhy } from '@/lib/say';
import { momentInWords } from '@/lib/time';
import { useFoundMessages, useTalk } from './data';

/** Finds something said in this conversation and goes there, however long ago it was. Older pages are asked for until it is there. */
export function FindMessage({ log }: { log: RefObject<HTMLDivElement | null> }) {
  const { timeZone } = useProject();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const words = useDeferredValue(search);
  const { data: found = [], isFetching } = useFoundMessages(words);
  const { fetchNextPage } = useTalk();
  const goTo = async (id: string) => {
    setOpen(false);
    const find = () => log.current?.querySelector<HTMLElement>(`[data-message="${id}"]`);
    while (!find()) {
      const { hasNextPage, isError } = await fetchNextPage();
      await new Promise(requestAnimationFrame);
      if (isError) sayWhy(null);
      if (isError || !hasNextPage) break;
    }
    find()?.scrollIntoView({ block: 'center' });
    find()?.focus({ preventScroll: true });
  };
  return (
    <Pop title="Search in this conversation" align="end" className="w-[420px]" open={open} onOpenChange={(next) => { setOpen(next); setSearch(''); }} trigger={<Button variant="ghost" size="icon" aria-label="Search in this conversation"><Search /></Button>}>
      {() => (
        <SearchMenu placeholder="Search in this conversation" search={search} onSearch={setSearch} enter="Go there" shouldFilter={false} first={found[0]?.id ?? ''}>
          <CommandGroup>
            {words.trim() && found.map((m) => (
              <CommandItem key={m.id} value={m.id} onSelect={() => void goTo(m.id)} className="flex-col items-start gap-0.5">
                <span className="text-meta text-faint">{m.mine ? 'You' : 'The assistant'}, {momentInWords(m.at, timeZone, now)}</span><span className="line-clamp-2 text-sm">{m.text}</span>
              </CommandItem>
            ))}
            {words.trim() && !isFetching && found.length === 0 && <p className="px-2.5 py-2 text-sm text-muted-foreground">Nobody said “{words.trim()}” here</p>}
          </CommandGroup>
        </SearchMenu>
      )}
    </Pop>
  );
}
