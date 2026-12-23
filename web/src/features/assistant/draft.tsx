import { X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Box, FullPage } from '@/components/box';
import { Loading } from '@/components/states';
import { Button } from '@/components/ui/button';
import { usePhone } from '@/hooks/use-width';
import type { DraftShown } from '@/lib/api';
import { useAccept, useDiscard, useDraft, useLeaveOut } from './data';
import { Compared } from './words';

export const count = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`;
export const draftTitle = (changes: number) => `Draft, ${count(changes)}`;
const small = 'text-xs font-medium text-faint';

/** Everything the draft would change, and what was assumed. Accepting is offered only below all of it. */
function Changes({ draft }: { draft: DraftShown }) {
  const leaveOut = useLeaveOut();
  return (
    <div data-draft tabIndex={-1} className="outline-none divide-y *:px-4 *:py-3.5 max-md:*:px-5">
      {draft.changes.map(({ path, index, title, heading, was, now }) => (
        <section key={`${path} ${index}`} aria-label={title}>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <h3 className={small}>{title}{heading && !now.includes(heading) && `, under “${heading.replace(/^#+ /, '')}”`}</h3>
            <Button variant="link" size="text" disabled={leaveOut.isPending} onClick={(event) => {
              // The button goes away with its change, so the keyboard goes on from the draft itself.
              const place = event.currentTarget.closest<HTMLElement>('[data-draft]');
              leaveOut.mutate({ stamp: draft.stamp, path, index }, { onSuccess: () => place?.focus() });
            }}>Leave out</Button>
          </div>
          <div className="flex gap-3">
            {was.length === 0 && <span className="text-meta leading-(--text-document--line-height) font-medium text-assistant">New</span>}
            <Compared was={was.join('\n\n')} now={now.join('\n\n')} />
          </div>
        </section>
      ))}
      {draft.clashes.map(({ title, hand, draft: theirs }, i) => (
        <section key={i} className="flex flex-col gap-1.5">
          <h3 className={small}>{title}. You changed this yourself meanwhile, so yours stays</h3>
          <p className="font-document text-document whitespace-pre-wrap">{hand.join('\n\n') || 'You took it out.'}</p>
          {theirs.length > 0 && <><h4 className={small}>The draft had said</h4><p className="font-document text-document whitespace-pre-wrap text-muted-foreground">{theirs.join('\n\n')}</p></>}
        </section>
      ))}
      {draft.assumed.length > 0 && <section><h3 className={small}>Assumed, please check</h3><ul className="mt-1.5 flex flex-col gap-1.5 text-sm">{draft.assumed.map((a) => <li key={a}>{a}</li>)}</ul></section>}
    </div>
  );
}

/** Throwing it away asks once, because it can't be brought back. */
function Decide({ draft, onDone }: { draft: DraftShown; onDone?: () => void }) {
  const [sure, setSure] = useState(false);
  const accept = useAccept();
  const discard = useDiscard();
  const busy = accept.isPending || discard.isPending;
  /** Where it stood there is only a line now, so the keyboard goes on with what to say next. */
  const done = () => { onDone?.(); requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-write]')?.focus({ preventScroll: true })); };
  if (sure) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 max-md:*:flex-1"><p className="mr-auto text-sm max-md:basis-full">Discard this draft? It can't be brought back.</p>
        <Button variant="ghost" autoFocus onClick={() => setSure(false)}>Keep it</Button><Button disabled={busy} onClick={() => discard.mutate(draft.stamp, { onSuccess: done })}>Discard</Button></div>
    );
  }
  return (
    <div className="flex gap-2 max-md:flex-row-reverse max-md:*:flex-1">
      <Button disabled={busy} onClick={() => accept.mutate(draft.stamp, { onSuccess: done })}>Accept</Button>
      <Button variant="ghost" className="max-md:border-input" disabled={busy} onClick={() => setSure(true)}>Discard</Button>
    </div>
  );
}

/** Without a level of its own in a box, which has the same words as its title. */
const Head = ({ draft, as: Title, children }: { draft: DraftShown; as: 'h2' | 'span'; children?: ReactNode }) => (
  <header className="flex items-center gap-3 bg-assistant-tint px-4 py-2.5"><Title className="flex-1 text-sm font-semibold" {...(Title === 'span' && { 'aria-hidden': true })}>{draftTitle(draft.changes.length)}</Title><span className="text-meta text-muted-foreground">Nothing changes until you accept</span>{children}</header>
);

/** The draft where it was shown in the conversation. Where there is no room it opens in a box, or on a phone on a page of its own. */
export function DraftCard({ small, onReview }: { small: boolean; onReview: () => void }) {
  const { data: draft } = useDraft();
  const phone = usePhone();
  if (!draft) return null;
  if (phone || small) return <Button variant="outline" className="self-start" onClick={onReview}>Review the draft</Button>;
  return (
    <section data-draft tabIndex={-1} aria-label="Draft" className="outline-none overflow-hidden rounded-xl border border-assistant-line">
      <Head draft={draft} as="h2" />
      <Changes draft={draft} />
      <footer className="px-3 pt-2.5 pb-3"><Decide draft={draft} /></footer>
    </section>
  );
}

/** The same draft from anywhere: a box on a computer, a page on a phone. */
export function DraftBox({ onClose }: { onClose: () => void }) {
  const { data: draft, isPending } = useDraft();
  const phone = usePhone();
  const content = isPending ? <Loading label="Loading the draft" /> : draft ? <Changes draft={draft} /> : <p className="p-5 text-sm text-muted-foreground">There is no draft any more.</p>;
  if (phone) {
    return (
      <FullPage title="Draft" onClose={onClose} footer={draft && <Decide draft={draft} onDone={onClose} />}>
        <p className="px-5 text-meta text-muted-foreground">Nothing changes until you accept</p>{content}
      </FullPage>
    );
  }
  return (
    <Box title={draft ? draftTitle(draft.changes.length) : 'Draft'} heading="hidden" open onClose={onClose} className="gap-0 overflow-hidden p-0 sm:max-w-[680px]">
      {draft && <Head draft={draft} as="span"><Button variant="ghost" size="icon" className="-my-1 -mr-2" aria-label="Close" onClick={onClose}><X /></Button></Head>}
      <div className="max-h-[60dvh] overflow-y-auto overscroll-contain">{content}</div>
      {draft && <footer className="border-t px-3 py-3"><Decide draft={draft} onDone={onClose} /></footer>}
    </Box>
  );
}
