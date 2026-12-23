import { TriangleAlert } from 'lucide-react';
import { Fragment, useState, type RefObject } from 'react';
import { AssistantMark } from '@/components/marks';
import { CouldntLoad, Loading } from '@/components/states';
import { Button } from '@/components/ui/button';
import { useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import { above } from '@/lib/say';
import { moment } from '@/lib/time';
import { cn } from '@/lib/utils';
import { useTalk, useWrite } from './data';
import { DraftBox } from './draft';
import { Mine, Theirs, Waiting } from './said';
import { WriteBox } from './write-box';

const HOUR = 3_600_000;

/** What the admin and the assistant said, with the box to write in: on a page of its own, or `narrow` beside another. */
export function Conversation({ narrow = false, log }: { narrow?: boolean; log?: RefObject<HTMLDivElement | null> }) {
  const { name, timeZone } = useProject();
  const now = useNow();
  const { data: talk, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useTalk();
  const { unsent, write, again, drop } = useWrite();
  const [reviewing, setReviewing] = useState(false);
  const messages = talk?.messages ?? [];
  const last = messages.at(-1);
  const width = cn('mx-auto w-full', narrow ? 'px-4' : 'max-w-[728px] px-6 max-md:px-4');

  return (
    <>
      {!talk ? (error ? <CouldntLoad what="the conversation" error={error} again={() => void refetch()} /> : <Loading label="Loading the conversation" />) : (
        // From the bottom up, so it opens at the last message and stays there while new ones come.
        <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain">
          <div ref={log} role="log" aria-label="Conversation" className={cn(width, 'mb-auto flex flex-col pt-2', narrow ? 'gap-5 pb-5' : 'gap-6 pb-8')}>
            {hasNextPage && <Button variant="link" size="text" className="self-center" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>Show earlier messages</Button>}
            {messages.map((said, i) => {
              const before = messages[i - 1];
              const next = messages.slice(i + 1).find((m) => m.mine)?.text ?? unsent[0]?.text ?? null;
              return (
                <Fragment key={said.id}>
                  {(!before || Date.parse(said.at) - Date.parse(before.at) > HOUR) && <p className="flex items-center gap-3 pt-2 text-xs font-medium text-faint before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{moment(said.at, timeZone, now)}</p>}
                  <div data-message={said.id} tabIndex={-1} className={cn('rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-8 focus-visible:ring-offset-background', before?.mine === false && !said.mine && '-mt-3')}>
                    {said.mine ? <Mine said={said} /> : <Theirs said={said} next={next} follows={before?.mine === false} narrow={narrow} onSay={write} onReview={() => setReviewing(true)} />}
                  </div>
                </Fragment>
              );
            })}
            {messages.length + unsent.length === 0 && (
              <div className="flex flex-col gap-1.5 pt-10"><h2 className="text-title font-semibold">Nothing said yet</h2>
                <p className="max-w-[480px] text-body text-muted-foreground">Say what {name} is, who is on the team and what should happen. The assistant asks what it still needs to know, and writes a draft.</p></div>
            )}
            {unsent.map((m) => <Waiting key={m.key} message={m} again={() => again(m)} drop={() => drop(m.key)} />)}
            {talk.state === 'thinking' && <p role="status" className="flex items-center gap-3 text-meta text-faint">{!narrow && <AssistantMark className="size-5" />}<span className="animate-pulse">{talk.doing ?? 'Thinking'}</span></p>}
            {talk.state === 'stuck' && last?.mine && <p role="status" className="flex items-start gap-3 rounded-lg border px-4 py-3 text-sm"><TriangleAlert className="mt-0.5 size-4" />None of the AI accounts can answer now. Your message is kept, and gets its answer when one works again.</p>}
          </div>
        </div>
      )}
      <div ref={narrow ? undefined : above} className={cn('shrink-0', narrow ? 'p-3' : 'mx-auto w-full max-w-[728px] px-6 pb-6 max-md:px-3 max-md:pb-3')}><WriteBox onSend={write} narrow={narrow} /></div>
      {reviewing && <DraftBox onClose={() => setReviewing(false)} />}
    </>
  );
}
