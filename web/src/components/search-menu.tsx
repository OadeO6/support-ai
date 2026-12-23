import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Command, CommandInput, CommandList } from '@/components/ui/command';
import { Kbd } from '@/components/ui/kbd';

/** Every word typed has to be in it, wherever that is: "ng" finds Ngozi and then Gbenga, because a word that starts with it comes first. */
export const contains = (value: string, search: string) => {
  const [text, words] = [` ${value.toLowerCase()}`, search.toLowerCase().trim().split(/\s+/)];
  return !words.every((word) => text.includes(word)) ? 0 : words.every((word) => text.includes(` ${word}`)) ? 1 : 0.5;
};

type Props = ComponentProps<typeof Command> & { placeholder: string; search: string; onSearch: (text: string) => void; /** What Enter does here, shown at the bottom on a computer. */ enter?: string; escape?: string | undefined; /** For results that come from the server: the one Enter takes, until someone moves away from it. */ first?: string | undefined; children: ReactNode };

/** The one searchable list, used for people, labels, filters, issues and names of details. */
export function SearchMenu({ placeholder, search, onSearch, enter, escape = 'Close', first, children, ...props }: Props) {
  const [at, setAt] = useState('');
  // Results arrive one list after another, and the menu would stay on whatever came first. So only a person moves it.
  const moved = useRef(false);
  useEffect(() => { moved.current = false; if (first !== undefined) setAt(first); }, [first, search]);
  return (
    <Command value={at} onValueChange={(to) => { if (first === undefined || moved.current) setAt(to); }} label={placeholder} filter={contains} loop
      onKeyDownCapture={(event) => { if (event.key !== 'Enter') moved.current = true; }} onPointerMoveCapture={() => { moved.current = true; }} {...props}>
      <CommandInput autoFocus placeholder={placeholder} value={search} onValueChange={onSearch} />
      <CommandList>{children}</CommandList>
      {enter && (
        <div className="flex shrink-0 gap-4 border-t px-3.5 py-2 text-xs font-medium text-faint max-md:hidden">
          <span className="flex items-center gap-1.5"><Kbd>Enter</Kbd>{enter}</span>
          <span className="flex items-center gap-1.5"><Kbd>Esc</Kbd>{escape}</span>
        </div>
      )}
    </Command>
  );
}
