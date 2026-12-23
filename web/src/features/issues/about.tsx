// Status, people, urgency and labels: at the side where there is room, and as buttons and rows on a phone or beside the board.
import { Flag, Plus, Split, Tag, UsersRound } from 'lucide-react';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { STATUS, StatusMark } from '@/components/marks';
import { Face, NoFace } from '@/components/person';
import { ChoiceRow } from '@/components/choice-row';
import { Pop } from '@/components/pop';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useNameOf } from '@/features/project';
import type { FullIssue } from '@/lib/api';
import { cn } from '@/lib/utils';
import { firstName, listed, numberText } from '@/lib/words';
import { AssignIssue, AssignMenu } from './assign-menu';
import { useChange } from './data';
import { Waiting } from './facts';
import { isFinished } from './order';
import { LabelMenu } from './label-menu';
import { AddRelated, RelatedList } from './related';

type Shown = { issue: FullIssue };
const flat = 'relative -mx-1.5 -my-1 flex max-w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 aria-expanded:bg-muted';

/** Choosing who has it, and who helps. The same menu, opened from different places. */
function useAssigning({ issue }: Shown) {
  const change = useChange();
  const helpers = issue.helpers.map((h) => h.id!);
  return {
    assign: (trigger: ReactElement) => (isFinished(issue) ? null : <AssignIssue card={issue} trigger={trigger} />),
    help: (trigger: ReactElement, align?: 'end') => <AssignMenu trigger={trigger} placeholder="Who is helping?" labels={issue.labels} chosen={helpers} without={issue.assignee ? [issue.assignee.id!] : []} {...(align && { align })}
      onChoose={(person) => { if (person?.id) change.mutate({ number: issue.number, patch: { helpers: { [helpers.includes(person.id) ? 'remove' : 'add']: [person.id] } } }); }} />,
    urgent: (urgent: boolean) => change.mutate({ number: issue.number, patch: { urgent } }),
    onLabel: (label: string, on: boolean) => change.mutate({ number: issue.number, patch: { labels: { [on ? 'add' : 'remove']: [label] } } }),
  };
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div className="flex min-h-5 items-start gap-2"><dt className="w-[84px] shrink-0 pt-px text-meta text-faint">{name}</dt><dd className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm">{children}</dd></div>;

export function SideFacts({ issue }: Shown) {
  const nameOf = useNameOf();
  const { assign, help, urgent, onLabel } = useAssigning({ issue });
  const has = issue.assignee ? <><Face name={issue.assignee.name} size="small" /><span className="truncate">{nameOf(issue.assignee)}</span></> : <><NoFace size="small" /><span className="text-muted-foreground">Assign</span></>;
  return (
    <dl className="flex flex-col gap-[18px]">
      <Fact name="Status"><StatusMark status={issue.status} className="mr-0.5" />{STATUS[issue.status]}</Fact>
      <Fact name="Assigned to">{assign(<button type="button" className={flat}>{has}</button>) ?? (issue.assignee ? has : <span className="text-muted-foreground">Nobody</span>)}</Fact>
      <Fact name="Helping">{help(<button type="button" className={cn(flat, 'flex-wrap')}>{issue.helpers.length > 0 ? issue.helpers.map((h) => <span key={h.id} className="flex items-center gap-2"><Face name={h.name} size="small" />{nameOf(h)}</span>) : <span className="text-muted-foreground">Nobody</span>}</button>)}</Fact>
      <Fact name="Urgent"><button type="button" aria-pressed={issue.urgent} className={cn(flat, issue.urgent ? 'text-urgent' : 'text-muted-foreground')} onClick={() => urgent(!issue.urgent)}>{issue.urgent && <Flag className="size-3.5" />}{issue.urgent ? 'Yes' : 'No'}</button></Fact>
      <Fact name="Labels">{issue.labels.map((label) => <Badge key={label} variant="outline" className="max-w-full shrink justify-start"><span className="truncate" title={label}>{label}</span></Badge>)}<LabelMenu labels={issue.labels} onLabel={onLabel} align="end" trigger={<Button variant="ghost" size="icon" className="-my-1 size-6" aria-label="Change labels"><Plus className="size-3.5" /></Button>} /></Fact>
    </dl>
  );
}

const Chip = ({ className, ...props }: ComponentProps<'button'>) => <button type="button" className={cn('flex h-7 max-w-full items-center gap-2 rounded-full border border-input px-2.5 text-meta outline-none focus-visible:ring-2 focus-visible:ring-ring/60 max-md:h-11 max-md:px-3.5 enabled:hover:bg-muted', className)} {...props} />;
/** The three facts that decide what to do next, under the title. */
export function Chips({ issue, onWaits }: Shown & { onWaits: () => void }) {
  const nameOf = useNameOf();
  const { assign } = useAssigning({ issue });
  const who = <Chip disabled={isFinished(issue)}>{issue.assignee ? <><Face name={issue.assignee.name} size="small" />{firstName({ name: nameOf(issue.assignee) })}</> : <><NoFace size="small" />Assign</>}</Chip>;
  return (
    <div className="flex flex-wrap gap-2">
      <Chip disabled><StatusMark status={issue.status} />{STATUS[issue.status]}</Chip>
      {assign(who) ?? (issue.assignee && who)}
      {issue.waiting.length > 0 && <Chip onClick={onWaits}><Waiting card={issue} /></Chip>}
    </div>
  );
}

/** The rest, one below the other. */
export function MoreFacts({ issue, linkTo }: Shown & { linkTo: (issue: number) => string }) {
  const nameOf = useNameOf();
  const { help, urgent, onLabel } = useAssigning({ issue });
  return (
    <div className="flex flex-col">
      <LabelMenu labels={issue.labels} onLabel={onLabel} align="end" trigger={<ChoiceRow className="-mx-2" mark={<Tag />} name="Labels">{issue.labels.join(', ') || 'None'}</ChoiceRow>} />
      {help(<ChoiceRow className="-mx-2" mark={<UsersRound />} name="Helping">{listed(issue.helpers.map((h) => firstName({ name: nameOf(h) }))) || 'Nobody'}</ChoiceRow>, 'end')}
      <label className="flex min-h-9 items-center gap-3 text-sm max-md:min-h-12"><Flag className="size-4 text-muted-foreground max-md:size-5" /><span className="flex-1">Urgent</span><Switch checked={issue.urgent} onCheckedChange={urgent} /></label>
      {issue.related.length > 0 ? (
        <Pop title="Related" showTitle align="end" trigger={<ChoiceRow className="-mx-2" mark={<Split />} name="Related">{issue.related.map((r) => numberText(r.number)).join(', ')}</ChoiceRow>}>
          {() => <div className="flex flex-col gap-3 p-4 max-md:px-5"><RelatedList issue={issue} linkTo={linkTo} /><AddRelated issue={issue} trigger={<Button variant="outline" className="self-start"><Plus />Link another issue</Button>} /></div>}
        </Pop>
      ) : <AddRelated issue={issue} trigger={<ChoiceRow className="-mx-2" mark={<Split />} name="Related">None</ChoiceRow>} />}
    </div>
  );
}
