import { ChevronDown, Columns3, List, SlidersHorizontal } from 'lucide-react';
import { useId } from 'react';
import { Toggle } from '@/components/form';
import { Pop } from '@/components/pop';
import { Button } from '@/components/ui/button';
import { usePhone } from '@/hooks/use-width';
import { cn } from '@/lib/utils';
import { SORTS, type Sort } from './order';
import { useDisplay, type Display } from './use-view';

function Choose<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Record<T, string>; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <label htmlFor={id} className="text-muted-foreground">{label}</label>
      <span className="relative flex items-center gap-1">
        <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className="cursor-pointer appearance-none rounded-md bg-transparent py-0.5 pr-5 pl-1.5 text-right font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-11">
          {(Object.entries(options) as [T, string][]).map(([key, name]) => <option key={key} value={key} className="bg-popover">{name}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-1 size-3.5 text-muted-foreground" />
      </span>
    </div>
  );
}

/** How the issues are laid out, for this person in this browser. */
export function DisplayMenu() {
  const [display, change] = useDisplay();
  const phone = usePhone();
  const layout = (value: Display['layout'], Icon: typeof List, words: string) => (
    <button type="button" aria-pressed={display.layout === value} onClick={() => change({ layout: value })} className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-md py-1 text-meta font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60', display.layout === value && 'bg-card text-foreground shadow-xs')}><Icon className="size-3.5" />{words}</button>
  );
  return (
    <Pop title="Display" align="end" className="w-[280px]" trigger={<Button variant="ghost" className="@max-2xl:size-8 @max-2xl:px-0 max-md:size-11!" aria-label="Display"><SlidersHorizontal /><span className="@max-2xl:hidden">Display</span></Button>}>
      {() => (
        <div className="flex flex-col gap-3.5 p-3.5 max-md:px-5">
          {!phone && <div className="flex gap-0.5 rounded-lg bg-muted p-0.5">{layout('board', Columns3, 'Board')}{layout('list', List, 'List')}</div>}
          {display.layout === 'list' && <Choose label="Group by" value={display.group} options={{ status: 'Status', person: 'Person' }} onChange={(group) => change({ group })} />}
          <Choose<Sort> label="Sort by" value={display.sort} options={SORTS} onChange={(sort) => change({ sort })} />
          <hr />
          <Toggle label="Show resolved" checked={display.resolved} onCheckedChange={(resolved) => change({ resolved })} />
          <Toggle label="Show closed" checked={display.closed} onCheckedChange={(closed) => change({ closed })} />
        </div>
      )}
    </Pop>
  );
}
