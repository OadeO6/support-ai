import { Check, ChevronRight, FileText, Lightbulb, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { AssistantMark, StatusMark } from '@/components/marks';
import { FaceOf } from '@/components/person';
import { Button } from '@/components/ui/button';
import { useProject } from '@/features/project';
import type { Changed, Noted, Said } from '@/lib/api';
import { cn } from '@/lib/utils';
import { listed, lowerFirst, numberText } from '@/lib/words';
import { fileAddress, useAnswer, useForget, useUndoChange, type Unsent } from './data';
import { count, DraftCard } from './draft';
import { Words } from './words';

const bubble = 'max-w-[min(600px,100%)] rounded-xl bg-muted px-4 py-2.5 text-body wrap-anywhere whitespace-pre-wrap max-md:max-w-[82%]';

function Files({ files }: Pick<Said, 'files'>) {
  const { id } = useProject();
  return files.length === 0 ? null : <ul className="flex flex-wrap gap-2 text-meta">{files.map((f) => <li key={f.id}><a href={fileAddress(id, f.id)} target="_blank" rel="noreferrer" className="flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 hover:bg-quiet max-md:min-h-11"><FileText className="size-3.5 text-muted-foreground" />{f.name}</a></li>)}</ul>;
}

export const Mine = ({ said }: { said: Said }) => <div className="flex flex-col items-end gap-2">{said.text && <p className={bubble}>{said.text}</p>}<Files files={said.files} /></div>;

/** On its way, or not sent. The words stay either way. */
export const Waiting = ({ message, again, drop }: { message: Unsent; again: () => void; drop: () => void }) => (
  <div className="flex flex-col items-end gap-1.5">
    <p className={cn(bubble, message.problem === null && 'opacity-60')}>{message.text || message.files.map((f) => f.name).join(', ')}</p>
    {message.problem !== null && (
      <div role="alert" className="flex flex-wrap items-center justify-end gap-x-3 text-meta text-destructive"><span className="flex items-center gap-1.5"><TriangleAlert className="size-3.5" />Not sent. {message.problem}</span>
        <Button variant="link" size="text" className="text-foreground" onClick={again}>Try again</Button><Button variant="link" size="text" onClick={drop}>Take it back</Button></div>
    )}
  </div>
);

/** The next thing in the same sentence: "Read Support group, what it did there" instead of saying everything twice. */
const goesOn = (first: string, next: string) => (next === `Read what it did in ${first.replace(/^Read /, '')}` ? 'what it did there' : first.startsWith('Read ') && next.startsWith('Read ') ? next.slice(5) : lowerFirst(next));
/** What it looked at before it answered. Two things in a line, and all of them when it is pressed. */
function Looked({ at }: { at: string[] }) {
  const [open, setOpen] = useState(false);
  if (at.length === 0) return null;
  const [first, ...rest] = at as [string, ...string[]];
  const more = at.length - 2;
  return (
    <div className="text-meta text-faint">
      {more <= 0 ? <p>{listed([first, ...rest.map((next) => goesOn(first, next))])}</p> : (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex items-center gap-1 rounded-sm text-left outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-11">
          {first}, {goesOn(first, rest[0]!)}, and {more} more<ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
        </button>
      )}
      {open && <ul className="mt-1 flex flex-col gap-0.5">{at.slice(2).map((what) => <li key={what}>{what}</li>)}</ul>}
    </div>
  );
}

/** Something it changed on the board, on someone's word. The issue is shown as it is now. */
function ChangedIssue({ changed: { issue, did, entry }, repeated }: { changed: Changed; /** The same issue stands above already. */ repeated: boolean }) {
  const { id } = useProject();
  const undo = useUndoChange();
  return (
    <div className="flex flex-col gap-2">
      {!repeated && (
        <Link to={`/p/${id}/issues/${issue.number}`} className="flex min-h-9 items-center gap-2.5 rounded-lg border px-3 py-1.5 text-sm outline-none hover:bg-quiet focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-12">
          <StatusMark status={issue.status} /><span className="text-meta text-faint">{numberText(issue.number)}</span><span className="min-w-0 flex-1 truncate font-medium">{issue.title}</span><FaceOf who={issue.assignee} size="small" />
        </Link>
      )}
      <p className="flex items-baseline justify-between gap-3 text-meta text-muted-foreground"><span>{did[0]!.toUpperCase()}{did.slice(1)}</span>
        {entry !== null && <Button variant="link" size="text" disabled={undo.isPending} onClick={() => undo.mutate({ issue: issue.number, entry })}>Undo</Button>}</p>
    </div>
  );
}

function NotedDown({ noted: { id, text, where, now } }: { noted: Noted }) {
  const forget = useForget();
  const words = lowerFirst(text).replace(/\.$/, '');
  return (
    <div className="flex items-start gap-2.5 rounded-lg bg-quiet px-3 py-2 text-sm">
      <Lightbulb className="mt-0.5 size-4 text-assistant" />
      <p className={cn('min-w-0 flex-1', now !== 'holds' && 'text-faint')}>{now === 'undone' ? <>Taken back: <del>{text}</del></> : now === 'refused' ? <>You said no to this: <del>{text}</del></> : <>Noted: {words}.{now === 'holds' ? ` It holds ${where}.` : now === 'ended' ? ' It has ended.' : ' It was changed since.'}</>}</p>
      {now === 'holds' && <Button variant="link" size="text" className="mt-px" disabled={forget.isPending} onClick={() => forget.mutate(id)}>Undo</Button>}
    </div>
  );
}

/** Where a draft stood once it was decided on, or a newer one took its place. */
function OldDraft({ said }: { said: Said }) {
  const [open, setOpen] = useState(false);
  if (said.decided) return <p className="flex items-center gap-2 text-meta text-muted-foreground"><Check className="size-3.5" />{said.decided.accepted ? `You accepted ${count(said.decided.changes)}` : 'You discarded the draft'}</p>;
  return (
    <div className="text-meta text-muted-foreground">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-11">Showed the draft as it was then<ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} /></button>
      {open && <div className="mt-3 border-l-2 pl-4"><Words text={said.text} quotes={[]} /></div>}
    </div>
  );
}

const CHOICES = ['Work out a change', 'Leave it as it is'];
/** One message of the assistant's, with what it did around it. `next` is what the admin wrote after it, if anything. */
export function Theirs({ said, next, follows, narrow, onSay, onReview }: { said: Said; next: string | null; /** Comes right after another of its messages. */ follows: boolean; narrow: boolean; onSay: (text: string) => void; onReview: () => void }) {
  const answer = useAnswer();
  return (
    <div className={cn('relative flex flex-col gap-3', !narrow && 'md:pl-8')}>
      {!follows && !narrow && <AssistantMark className="absolute top-0.5 left-0 size-5 max-md:hidden" />}
      <Looked at={said.looked} />
      {said.draft === 'now' ? <DraftCard small={narrow} onReview={onReview} /> : said.draft === 'before' ? <OldDraft said={said} /> : <Words text={said.text} quotes={said.quotes} />}
      <Files files={said.files} />
      {said.changed.map((c, i) => <ChangedIssue key={`${c.issue.number} ${c.did}`} changed={c} repeated={said.changed.slice(0, i).some((other) => other.issue.number === c.issue.number)} />)}
      {said.noted.map((n) => <NotedDown key={n.id} noted={n} />)}
      {said.asks && <div className="flex gap-2">{[true, false].map((yes) => <Button key={String(yes)} variant={yes ? 'default' : 'outline'} disabled={answer.isPending} onClick={() => answer.mutate({ item: said.asks!.id, yes })}>{yes ? 'Yes' : 'No'}</Button>)}</div>}
      {said.quotes.length > 0 && next === null && <div className="flex flex-wrap gap-2">{CHOICES.map((c, i) => <Button key={c} variant={i === 0 ? 'default' : 'outline'} onClick={() => onSay(c)}>{c}</Button>)}</div>}
    </div>
  );
}
