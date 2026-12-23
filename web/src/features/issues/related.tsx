import { X } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { StatusMark } from '@/components/marks';
import { Pop } from '@/components/pop';
import { Button } from '@/components/ui/button';
import type { FullIssue } from '@/lib/api';
import { numberText } from '@/lib/words';
import { useRelate } from './data';
import { IssueSearch } from './issue-search';
import { SectionHead } from './section-head';

export function AddRelated({ issue, trigger }: { issue: FullIssue; trigger: ReactElement }) {
  const relate = useRelate();
  return <Pop title="Link another issue" align="end" trigger={trigger} className="w-[354px]">{(close) => <IssueSearch about={issue} without={issue.related.map((r) => r.number)} placeholder="Find an issue by words or number" enter="Link it" onChoose={(other) => { relate.mutate({ number: issue.number, other, linked: true }); close(); }} />}</Pop>;
}

/** Issues worth looking at beside this one, each with one line saying why. The assistant links them, and so can the team. */
export function RelatedList({ issue, linkTo }: { issue: FullIssue; linkTo: (issue: number) => string }) {
  const relate = useRelate();
  return (
    <ul className="flex flex-col gap-2.5">
      {issue.related.map((other) => (
        <li key={other.number} className="group/related flex items-start gap-2 text-meta">
          <StatusMark status={other.status} className="mt-px" />
          <span className="min-w-0 flex-1">
            <Link to={linkTo(other.number)} className="block truncate rounded-sm text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/60">{numberText(other.number)} {other.title}</Link>
            {other.why && <span className="block text-faint">{other.why}</span>}
          </span>
          {other.removable && <Button variant="ghost" size="icon" aria-label={`Unlink ${numberText(other.number)}`} className="size-5 opacity-0 group-hover/related:opacity-100 focus-visible:opacity-100 max-md:size-11 max-md:opacity-100" onClick={() => relate.mutate({ number: issue.number, other: other.number, linked: false })}><X className="size-3.5" /></Button>}
        </li>
      ))}
    </ul>
  );
}
export const Related = ({ issue, linkTo }: { issue: FullIssue; linkTo: (issue: number) => string }) => (
  <section aria-label="Related" className="flex flex-col gap-2.5">
    <SectionHead title="Related" add={(trigger) => <AddRelated issue={issue} trigger={trigger} />} addLabel="Link another issue" narrow />
    <RelatedList issue={issue} linkTo={linkTo} />
  </section>
);
