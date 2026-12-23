import { ChevronRight, TriangleAlert } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { AssistantMark } from '@/components/marks';
import { CouldntLoad, Loading, OutOfDate } from '@/components/states';
import { Button } from '@/components/ui/button';
import { useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import { moment } from '@/lib/time';
import { useTalk, useWrite } from './data';
import { DraftBox, draftTitle } from './draft';
import { Mine, Theirs, Waiting } from './said';
import { WriteBox } from './write-box';

const HOUR = 3_600_000;

/** The admin and the assistant, alone. Everything about how it works is asked, corrected and worked out here. */
export function AssistantPage() {
  const { id, me, name, draft, connected, timeZone } = useProject();
  const now = useNow();
  const { data: talk, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useTalk();
  const { unsent, write, again, drop } = useWrite();
  const [reviewing, setReviewing] = useState(false);
  useEffect(() => { document.title = 'Assistant'; }, []);
  if (!me.admin) return <Navigate to={`/p/${id}`} replace />;
  const messages = talk?.messages ?? [];
  const last = messages.at(-1);
  const review = () => setReviewing(true);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-5 max-md:px-4">
        <h1 className="text-title font-semibold">Assistant</h1>
        {draft > 0 && <Button variant="ghost" className="rounded-full bg-assistant-tint text-meta text-assistant hover:bg-assistant-tint hover:text-foreground" onClick={review}>{draftTitle(draft)}<ChevronRight className="size-3.5" /></Button>}
      </header>
      {!connected && <OutOfDate />}
      {!talk ? (error ? <CouldntLoad what="the conversation" error={error} again={() => void refetch()} /> : <Loading label="Loading the conversation" />) : (
        // From the bottom up, so it opens at the last message and stays there while new ones come.
        <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain">
          <div role="log" aria-label="Conversation" className="mx-auto mb-auto flex w-full max-w-[728px] flex-col gap-6 px-6 pt-2 pb-8 max-md:px-4">
            {hasNextPage && <Button variant="link" size="text" className="self-center" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>Show earlier messages</Button>}
            {messages.map((said, i) => {
              const before = messages[i - 1];
              const next = messages.slice(i + 1).find((m) => m.mine)?.text ?? unsent[0]?.text ?? null;
              return (
                <Fragment key={said.id}>
                  {(!before || Date.parse(said.at) - Date.parse(before.at) > HOUR) && <p className="flex items-center gap-3 pt-2 text-xs font-medium text-faint before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{moment(said.at, timeZone, now)}</p>}
                  {said.mine ? <Mine said={said} /> : <Theirs said={said} next={next} follows={before?.mine === false} onSay={write} onReview={review} />}
                </Fragment>
              );
            })}
            {messages.length + unsent.length === 0 && (
              <div className="flex flex-col gap-1.5 pt-10"><AssistantMark className="mb-2 size-8" /><h2 className="text-title font-semibold">Nothing said yet</h2>
                <p className="max-w-[480px] text-body text-muted-foreground">Say what {name} is, who is on the team and what should happen. The assistant asks what it still needs to know, and writes a draft.</p></div>
            )}
            {unsent.map((m) => <Waiting key={m.key} message={m} again={() => again(m)} drop={() => drop(m.key)} />)}
            {talk.state === 'thinking' && <p role="status" className="flex items-center gap-3 text-meta text-faint"><AssistantMark className="size-5" /><span className="animate-pulse">{talk.doing ?? 'Thinking'}</span></p>}
            {talk.state === 'stuck' && last?.mine && <p role="status" className="flex items-start gap-3 rounded-lg border px-4 py-3 text-sm"><TriangleAlert className="mt-0.5 size-4" />None of the AI accounts can answer now. Your message is kept, and gets its answer when one works again.</p>}
          </div>
        </div>
      )}
      <div className="mx-auto w-full max-w-[728px] shrink-0 px-6 pb-6 max-md:px-3 max-md:pb-3"><WriteBox onSend={write} /></div>
      {reviewing && <DraftBox onClose={() => setReviewing(false)} />}
    </div>
  );
}
