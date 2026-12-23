import { Ban, CornerUpLeft, EyeOff, Hourglass, Split, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { ActionRow } from '@/components/action-row';
import { Box } from '@/components/box';
import { Actions, Field } from '@/components/form';
import { NotSaved } from '@/components/states';
import { Textarea } from '@/components/ui/textarea';
import { useProject } from '@/features/project';
import type { Card } from '@/lib/api';
import { useUnsent } from '@/lib/unsent';
import { firstName, listed, lowerFirst, numberText } from '@/lib/words';
import { useChange } from './data';
import { IssueSearch } from './issue-search';

type Issue = Pick<Card, 'number' | 'title' | 'waiting' | 'reporter'>;

/** Nothing has to be filled in. It says so when something is still awaited, because resolving ends that. */
export function ResolveBox({ issue, onClose }: { issue: Issue; onClose: () => void }) {
  const { id } = useProject();
  const [fixed, setFixed, forget] = useUnsent(`${id}/${issue.number}/fixed`, '');
  const change = useChange();
  const awaited = issue.waiting.map((w) => `${w.kind === 'detail' ? 'the ' : ''}${lowerFirst(w.what)}, from ${w.who.name}`);
  const resolve = () => void change.mutateAsync({ number: issue.number, patch: { status: 'resolved', ...(fixed.trim() && { resolution: fixed.trim() }) }, done: `${numberText(issue.number)} resolved`, quiet: true }).then(() => { forget(); onClose(); }, () => {});
  return (
    <Box title={`Resolve ${numberText(issue.number)}`} open onClose={onClose}>
      <form className="flex flex-col gap-3.5" onSubmit={(event) => { event.preventDefault(); resolve(); }}>
        {awaited.length > 0 && (
          <p className="flex gap-2 rounded-lg bg-quiet px-2.5 py-2 text-meta text-muted-foreground"><Hourglass className="mt-0.5 size-3.5" />
            <span>Still waiting for {listed(awaited)}. Resolving ends {awaited.length === 1 ? 'this' : awaited.length === 2 ? 'both' : 'all of them'}.</span></p>
        )}
        <Field label="What fixed it? You can leave this empty">{(field) => <Textarea {...field} autoFocus rows={2} maxLength={2000} value={fixed} onChange={(e) => setFixed(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) { e.preventDefault(); resolve(); } }} />}</Field>
        {change.error && <NotSaved>{change.error.message}</NotSaved>}
        <Actions onCancel={onClose} disabled={change.isPending}>Resolve</Actions>
      </form>
    </Box>
  );
}

const REASONS: { reason: 'withdrawn' | 'not_an_issue' | 'no_reply'; icon: LucideIcon; words: (reporter: string) => string; done: string }[] = [
  { reason: 'withdrawn', icon: CornerUpLeft, words: (r) => `${r} took it back`, done: 'closed' },
  { reason: 'not_an_issue', icon: Ban, words: () => 'It is not an issue', done: 'closed' },
  { reason: 'no_reply', icon: EyeOff, words: (r) => `${r} never replied`, done: 'closed' },
];

/** Why it ends without a fix. One tap closes it, except for a duplicate, where it asks of which one. */
export function CloseSteps({ issue, onDone }: { issue: Issue; onDone: () => void }) {
  const [duplicate, setDuplicate] = useState(false);
  const change = useChange();
  const close = (patch: { closeReason: 'withdrawn' | 'not_an_issue' | 'no_reply' | 'duplicate'; duplicateOf?: number }, done: string) => change.mutate({ number: issue.number, patch: { status: 'closed', ...patch }, done: `${numberText(issue.number)} ${done}` }, { onSettled: onDone });
  if (duplicate) return <IssueSearch about={issue} placeholder="Find an issue by words or number" enter="Close as a duplicate of it" onChoose={(other) => close({ closeReason: 'duplicate', duplicateOf: other }, `closed as a duplicate of ${numberText(other)}`)} />;
  return (
    <div className="p-1.5">
      <h2 className="px-2.5 py-2 text-sm font-semibold">Why is {numberText(issue.number)} closed?</h2>
      <ActionRow autoFocus icon={Split} onClick={() => setDuplicate(true)}>It is a duplicate</ActionRow>
      {REASONS.map(({ reason, icon, words, done }) => <ActionRow key={reason} icon={icon} disabled={change.isPending} onClick={() => close({ closeReason: reason }, done)}>{words(firstName(issue.reporter))}</ActionRow>)}
    </div>
  );
}
/** The same, after dropping a card on Closed, where there is no button to open it from. */
export const CloseBox = ({ issue, onClose }: { issue: Issue; onClose: () => void }) => (
  <Box title={`Close ${numberText(issue.number)}`} heading="hidden" open onClose={onClose} className="p-0"><div className="max-md:-m-5 max-md:-mt-3"><CloseSteps issue={issue} onDone={onClose} /></div></Box>
);
