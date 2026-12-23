import { Paperclip } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { AssistantMark } from '@/components/marks';
import { Face } from '@/components/person';
import { PickFiles } from '@/components/pick-files';
import { NotSaved } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useNameOf, useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import type { Activity as Entry, FullIssue } from '@/lib/api';
import { moment } from '@/lib/time';
import { above } from '@/lib/say';
import { useUnsent } from '@/lib/unsent';
import { cn } from '@/lib/utils';
import { firstName } from '@/lib/words';
import { useAddFiles, useAddNote, useUndo } from './data';
import { SectionHead } from './section-head';

const FEW = 8;

function Line({ entry, issue, narrow }: { entry: Entry; issue: number; narrow: boolean }) {
  const { timeZone } = useProject();
  const nameOf = useNameOf();
  const now = useNow();
  const undo = useUndo();
  const { by } = entry;
  const name = by.kind === 'person' ? firstName({ name: nameOf(by.who) }) : by.kind === 'assistant' ? 'The assistant' : 'The system';
  const when = <time dateTime={entry.at} className="shrink-0 text-meta text-faint">{moment(entry.at, timeZone, now)}</time>;
  const mark = by.kind === 'person' ? <Face name={by.who.name} /> : <span className="flex size-[22px] shrink-0 items-center justify-center"><AssistantMark className="size-[18px]" /></span>;
  if (entry.note !== null) {
    return (
      <li className="flex items-start gap-2.5">
        {mark}
        <div className={cn('min-w-0 flex-1', !narrow && 'rounded-lg border px-3 py-2.5')}>
          {!narrow && <div className="mb-1 flex justify-between gap-2"><span className="text-meta font-medium">{name}</span>{when}</div>}
          <p className="text-sm break-words whitespace-pre-wrap">{entry.note}</p>
          {narrow && <p className="text-meta text-faint">{name}, {when}</p>}
        </div>
      </li>
    );
  }
  const told = <p className="min-w-0 text-sm break-words text-muted-foreground">{name} {entry.did}{entry.wordOf && `, on ${firstName({ name: nameOf(entry.wordOf) }) === 'You' ? 'your' : `${firstName(entry.wordOf)}'s`} word`}</p>;
  const undoing = entry.undo && <Button variant="link" size="text" disabled={undo.isPending} onClick={() => undo.mutate({ number: issue, entry: entry.id })}>Undo</Button>;
  return (
    <li className={cn('flex gap-2.5', narrow ? 'items-start' : 'items-center')}>
      {mark}
      {narrow ? <div className="flex min-w-0 flex-1 flex-col">{told}<span className="flex items-center gap-3">{when}{undoing}</span></div>
        : <div className="flex min-w-0 flex-1 items-baseline gap-2">{told}{undoing}<span className="flex-1" />{when}</div>}
    </li>
  );
}

/** What happened, told by the log. The main things first, and everything on request. */
export function Activity({ issue, narrow }: { issue: FullIssue; narrow: boolean }) {
  const [all, setAll] = useState(false);
  const main = issue.activity.filter((e) => e.main);
  const shown = all ? issue.activity : main.slice(-FEW);
  return (
    <section aria-label="Activity" className="flex flex-col gap-3">
      <SectionHead title="Activity" narrow={narrow} {...(shown.length < issue.activity.length && !all && { add: () => <Button variant="ghost" size="text" className="-my-1 px-1 py-1" onClick={() => setAll(true)}>Show all {issue.activity.length}</Button> })} />
      <ul className="flex flex-col gap-3.5">{shown.map((entry) => <Line key={entry.id} entry={entry} issue={issue.number} narrow={narrow} />)}</ul>
    </section>
  );
}

/** A note is for the team. The assistant takes it into account and never repeats it to anyone else. */
export function NoteBox({ issue, bar = false }: { issue: number; /** On one line at the bottom of a phone. */ bar?: boolean }) {
  const { id } = useProject();
  const [text, setText] = useUnsent(`${id}/${issue}/note`, '');
  const add = useAddNote();
  const files = useAddFiles();
  // Someone may go on typing while it is being saved. Only what was sent is taken out.
  const save = () => { if (text.trim() && !add.isPending) add.mutateAsync({ number: issue, text }).then(() => setText((now) => now.replace(text, '').trimStart()), () => {}); };
  const box = (
    <Textarea aria-label="A note for the team" placeholder={bar ? 'Leave a note for the team' : 'Leave a note for the team. The assistant reads it too.'} rows={bar ? 1 : 2} maxLength={5000} value={text} aria-invalid={add.error ? true : undefined}
      className={bar ? 'max-h-32 min-h-11 rounded-3xl py-2.5' : 'min-h-0 border-0 bg-transparent p-0 focus-visible:ring-0'} onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) { e.preventDefault(); save(); } }} />
  );
  const clip = (button: ReactElement<{ onClick?: () => void }>) => <PickFiles trigger={button} onPick={(list) => files.mutate({ number: issue, files: list })} />;
  const problem = add.error && <NotSaved>{add.error.message}</NotSaved>;
  if (bar) {
    return (
      <form ref={above} className="flex flex-col gap-1 border-t bg-background px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]" onSubmit={(event) => { event.preventDefault(); save(); }}>
        {problem}
        <div className="flex items-end gap-1">{box}{text.trim() ? <Button type="submit" disabled={add.isPending}>Add</Button> : clip(<Button type="button" variant="ghost" size="icon" aria-label="Add a file"><Paperclip /></Button>)}</div>
      </form>
    );
  }
  return (
    <form className="flex flex-col gap-2 rounded-lg border border-input px-3.5 pt-3 pb-2.5 focus-within:border-ring" onSubmit={(event) => { event.preventDefault(); save(); }}>
      {box}
      <div className="flex items-center justify-end gap-2">{problem && <span className="mr-auto">{problem}</span>}{clip(<Button type="button" variant="ghost" size="icon" aria-label="Add a file"><Paperclip /></Button>)}<Button type="submit" variant="outline" disabled={add.isPending || !text.trim()}>{add.error ? 'Try again' : 'Add note'}</Button></div>
    </form>
  );
}
