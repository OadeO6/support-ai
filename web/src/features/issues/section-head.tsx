import { Plus } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/** The heading of a part of an issue, with its button for adding to it. In words where there is room, and a plus where there isn't. */
export function SectionHead({ title, count, note, add, addLabel, narrow }: { title: string; count?: number | undefined; note?: string | undefined; add?: (trigger: ReactElement) => ReactNode; addLabel?: string; narrow: boolean }) {
  return (
    <div className="flex min-h-5 items-center gap-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      {count !== undefined && count > 0 && <span className="text-meta text-faint">{count}</span>}
      {note && <span className="truncate text-meta text-faint">{note}</span>}
      <span className="flex-1" />
      {add?.(narrow
        ? <Button variant="ghost" size="icon" className="-my-1 -mr-1.5 size-7 max-md:-my-3 max-md:-mr-3" aria-label={addLabel}><Plus /></Button>
        : <Button variant="ghost" size="text" className="-my-1 px-1 py-1"><Plus className="size-3.5" />{addLabel}</Button>)}
    </div>
  );
}
