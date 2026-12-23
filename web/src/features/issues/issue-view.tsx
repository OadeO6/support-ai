import { useRef } from 'react';
import { Link } from 'react-router';
import { StatusMark } from '@/components/marks';
import { FaceOf } from '@/components/person';
import { useNameOf, useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import { usePhone } from '@/hooks/use-phone';
import type { FullIssue } from '@/lib/api';
import { moment } from '@/lib/time';
import { cn } from '@/lib/utils';
import { firstName, numberText } from '@/lib/words';
import { Chips, MoreFacts, SideFacts } from './about';
import { Activity, NoteBox } from './activity';
import { Attachments } from './attachments';
import { Description } from './description';
import { Details } from './details';
import { Editable } from './editable';
import { isFinished } from './issue-card';
import { Related } from './related';
import { Waits } from './waits';

const ENDED: Record<NonNullable<FullIssue['closeReason']>, string> = { duplicate: 'A duplicate', withdrawn: 'It was taken back', not_an_issue: 'It is not an issue', no_reply: 'Nobody replied' };

/** What fixed it, or why it was closed, with who said so. */
function Ending({ issue, linkTo }: { issue: FullIssue; linkTo: (issue: number) => string }) {
  const { timeZone } = useProject();
  const nameOf = useNameOf();
  const now = useNow();
  if (!isFinished(issue)) return null;
  const entry = issue.activity.findLast((e) => /^(resolved|closed) this/.test(e.did));
  const who = entry && (entry.wordOf ?? (entry.by.kind === 'person' ? entry.by.who : null));
  return (
    <div className="flex gap-2.5 rounded-lg bg-quiet px-3.5 py-3">
      <StatusMark status={issue.status} className="mt-0.5" />
      <div className="min-w-0">
        <p className="text-sm font-medium break-words">
          {issue.status === 'resolved' ? issue.resolution ?? 'Resolved' : issue.duplicateOf ? <>A duplicate of <Link to={linkTo(issue.duplicateOf.number)} className="underline underline-offset-2">{numberText(issue.duplicateOf.number)}</Link></> : issue.closeReason && ENDED[issue.closeReason]}
        </p>
        {entry && <p className="text-meta text-faint">{issue.status === 'resolved' ? 'Resolved' : 'Closed'}{who && ` by ${firstName({ name: nameOf(who) })}`}, {moment(entry.at, timeZone, now).replace(/^(Today|Yesterday)/, (d) => d.toLowerCase())}</p>}
      </div>
    </div>
  );
}

/** One issue. `narrow` is a phone or the panel beside the board, where everything is in one column. */
export function IssueView({ issue, narrow, linkTo }: { issue: FullIssue; narrow: boolean; linkTo: (issue: number) => string }) {
  const { timeZone } = useProject();
  const nameOf = useNameOf();
  const now = useNow();
  const phone = usePhone();
  const waits = useRef<HTMLDivElement>(null);
  const main = (
    <div className={cn('mx-auto flex w-full max-w-[680px] flex-col gap-8', narrow ? 'px-6 pt-2 pb-8 max-md:px-4' : 'px-0 pt-6 pb-10')}>
      <section className="flex flex-col gap-3">
        <Editable number={issue.number} field="title" label="title" text={issue.title} version={issue.version} className="text-display font-semibold"><h1 className="break-words">{issue.title}</h1></Editable>
        {narrow && <Chips issue={issue} onWaits={() => waits.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })} />}
        <Ending issue={issue} linkTo={linkTo} />
        <p className="flex min-w-0 items-center gap-2 text-meta text-faint">
          <FaceOf who={issue.reporter} size={phone ? 'large' : 'normal'} />
          <span className="flex min-w-0 gap-2 max-md:flex-col max-md:gap-0"><span className="truncate font-medium text-foreground">{nameOf(issue.reporter)}</span><span className="truncate">{issue.from ? `${phone ? '' : 'in '}${issue.from.interface}, ` : ''}{moment(issue.createdAt, timeZone, now)}</span></span>
        </p>
        <Description issue={issue} />
      </section>
      <Attachments issue={issue} narrow={phone} />
      <Details issue={issue} narrow={phone} />
      {narrow && !isFinished(issue) && <div ref={waits}><Waits issue={issue} narrow /></div>}
      {narrow && <MoreFacts issue={issue} linkTo={linkTo} />}
      <Activity issue={issue} narrow={phone} />
      <div className="max-md:hidden"><NoteBox issue={issue.number} /></div>
    </div>
  );
  if (narrow) return main;
  return (
    <div className="flex min-h-full">
      <div className="min-w-0 flex-1 px-12">{main}</div>
      <aside aria-label="About this issue" className="flex w-[304px] shrink-0 flex-col gap-[18px] border-l px-5 py-6">
        <SideFacts issue={issue} />
        {!isFinished(issue) && <><hr /><Waits issue={issue} narrow={false} /></>}
        <hr />
        <Related issue={issue} linkTo={linkTo} />
      </aside>
    </div>
  );
}
