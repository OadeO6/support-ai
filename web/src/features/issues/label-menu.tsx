import { Plus } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { Pop } from '@/components/pop';
import { contains, SearchMenu } from '@/components/search-menu';
import { Checkbox } from '@/components/ui/checkbox';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { sameName } from '@/lib/words';
import { useChoices } from './data';

/** The project's own labels, most used first, and a new one when none fits. */
export function LabelMenu({ trigger, labels, onLabel, align }: { trigger: ReactElement; labels: string[]; /** One label put on or taken off. */ onLabel: (label: string, on: boolean) => void; align?: 'start' | 'end' }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { data } = useChoices(open);
  const known = [...labels.filter((l) => !data?.labels.some((k) => sameName(k.label, l))).map((label) => ({ label, issues: 0 })), ...(data?.labels ?? [])];
  const typed = search.trim();
  const toggle = (label: string) => { onLabel(label, !labels.some((l) => sameName(l, label))); setSearch(''); };
  return (
    <Pop title="Labels" trigger={trigger} open={open} onOpenChange={(next) => { setOpen(next); setSearch(''); }} className="w-[280px]" {...(align && { align })}>
      {() => (
        <SearchMenu placeholder="Find or add a label" search={search} onSearch={setSearch} filter={(value, words) => (value.startsWith('new ') ? 1 : contains(value, words))}>
          <CommandGroup>
            {known.map(({ label, issues }) => (
              <CommandItem key={label} value={label} aria-checked={labels.some((l) => sameName(l, label))} onSelect={() => toggle(label)}>
                <Checkbox tabIndex={-1} aria-hidden checked={labels.some((l) => sameName(l, label))} className="pointer-events-none" /><span className="truncate">{label}</span>{issues > 0 && <span className="ml-auto text-meta text-faint">{issues}</span>}
              </CommandItem>
            ))}
            {typed && !known.some((k) => sameName(k.label, typed)) && <CommandItem value={`new ${typed}`} onSelect={() => toggle(typed)}><Plus />New label “{typed}”</CommandItem>}
            {!typed && known.length === 0 && <p className="px-2.5 py-2 text-sm text-muted-foreground">No labels yet. Type one.</p>}
          </CommandGroup>
        </SearchMenu>
      )}
    </Pop>
  );
}
