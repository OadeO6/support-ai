import { useRef, type ReactNode } from 'react';
import { NotSaved } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useProject } from '@/features/project';
import { Failed } from '@/lib/api';
import { useUnsent } from '@/lib/unsent';
import { cn } from '@/lib/utils';
import { useChange, useFreshIssue } from './data';
import { readable } from './written';

type Props = {
  number: number;
  field: 'title' | 'description';
  label: string;
  /** The text now, as it is written. */
  text: string;
  version: number;
  className?: string;
  /** How it is shown while nobody is writing. */
  children: ReactNode;
};

/** Only when the box opens. After that the cursor stays where the person puts it. */
const startAtEnd = (box: HTMLTextAreaElement | null) => box?.setSelectionRange(box.value.length, box.value.length);

/**
 * A text that becomes a box when it is pressed. What was typed is never lost: when it can't be saved it stays, and when
 * somebody changed the text meanwhile, theirs is shown above it to bring the two together.
 */
export function Editable({ number, field, label, text, version, className, children }: Props) {
  const { id } = useProject();
  const [writing, setWriting] = useUnsent<{ mine: string; from: string; version: number; theirs?: string } | null>(`${id}/${number}/${field}`, null);
  /** Pressed just now, and not opened by itself because something wasn't saved. Only then does the box take the cursor. */
  const wrote = useRef(false);
  const change = useChange();
  const fresh = useFreshIssue();
  const start = () => { wrote.current = true; setWriting({ mine: text, from: text, version }); };
  if (!writing) {
    return (
      // The words can be selected with the mouse, so the press is heard here and not by something lying on top of them.
      <div className="group/edit relative cursor-text" onClick={(event) => { if (!(event.target as Element).closest('a, button, label') && !window.getSelection()?.toString()) start(); }}>
        <div className={className}>{children}</div>
        <button type="button" autoFocus={wrote.current} aria-label={`Change the ${label}`} onClick={start} className="pointer-events-none absolute -inset-x-2 -inset-y-1 rounded-lg outline-none group-hover/edit:ring-1 group-hover/edit:ring-border focus-visible:ring-2 focus-visible:ring-ring/60" />
      </div>
    );
  }
  const save = async (as = writing) => {
    const mine = as.mine.trim();
    if (mine === as.from.trim()) { setWriting(null); return; }
    try {
      await change.mutateAsync({ number, patch: { [field]: mine, version: as.version }, quiet: true });
      setWriting(null);
    } catch (error) {
      if (!(error instanceof Failed) || error.status !== 412) return;
      const now = await fresh(number);
      const theirs = field === 'title' ? now.title : readable(now.description);
      // Something else about the issue changed, which has nothing to do with this text.
      if (theirs === as.from) await save({ ...as, version: now.version, from: as.from });
      else setWriting({ mine: as.mine, from: theirs, version: now.version, theirs });
    }
  };
  const problem = change.error && !(change.error instanceof Failed && change.error.status === 412) ? change.error : null;
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      {writing.theirs !== undefined && <div role="status" className="flex flex-col gap-2 text-sm"><p className="font-medium">Somebody changed this while you were writing. It now says:</p><p className="whitespace-pre-wrap text-muted-foreground">{writing.theirs}</p></div>}
      <Textarea ref={startAtEnd} aria-label={label} autoFocus={wrote.current} rows={field === 'title' ? 1 : 3} maxLength={field === 'title' ? 200 : 6000} value={writing.mine} aria-invalid={problem ? true : undefined}
        className={cn('min-h-0', className)}
        onChange={(e) => setWriting({ ...writing, mine: field === 'title' ? e.target.value.replace(/\n/g, ' ') : e.target.value })}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter' && (field === 'title' || e.ctrlKey || e.metaKey)) { e.preventDefault(); void save(); }
          if (e.key === 'Escape' && writing.mine === writing.from) { e.stopPropagation(); setWriting(null); }
        }} />
      <div className="flex items-center justify-end gap-2">
        {problem && <span className="mr-auto"><NotSaved>{problem.message}</NotSaved></span>}
        <Button type="button" variant="ghost" onClick={() => setWriting(null)}>Cancel</Button>
        <Button type="submit" disabled={change.isPending}>{problem ? 'Try again' : 'Save'}</Button>
      </div>
    </form>
  );
}
