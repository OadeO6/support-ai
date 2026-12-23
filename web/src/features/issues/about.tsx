// Status, people, urgency and labels: at the side where there is room, and as buttons and rows on a phone or beside the board.
import { ChevronRight, Flag, Plus, Split, Tag, UsersRound, type LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { STATUS, StatusMark } from '@/components/marks';
import { Face, NoFace } from '@/components/person';
import { Pop } from '@/components/pop';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useNameOf } from '@/features/project';
import type { FullIssue } from '@/lib/api';
import { cn } from '@/lib/utils';
import { firstName, listed, numberText } from '@/lib/words';
import { AssignMenu } from './assign-menu';
import { useChange } from './data';
import { Waiting } from './facts';
import { isFinished } from './issue-card';
import { LabelMenu } from './label-menu';
import { AddRelated, RelatedList } from './related';

type Shown = { issue: FullIssue };
const flat = 'relative -mx-1.5 -my-1 flex max-w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 aria-expanded:bg-muted';

/** Choosing who has it, and who helps. The same menu, opened from different places. */
function useAssigning({ issue }: Shown) {
  const change = useChange();
  const helpers = issue.helpers.map((h) => h.id!);
  return {
    assign: (trigger: ReactElement) => (isFinished(issue) ? null : <AssignMenu trigger={trigger} placeholder={`Assign ${numberText(issue.number)} to...`} labels={issue.labels} chosen={issue.assignee ? [issue.assignee.id!] : []} nobody={issue.assignee !== null}
      onChoose={(person) => change.mutate({ number: issue.number, patch: { assignee: person }, done: person ? `${numberText(issue.number)} assigned` : `Nobody has ${numberText(issue.number)} now` })} />),
    help: (trigger: ReactElement, align?: 'end') => <AssignMenu trigger={trigger} placeholder="Who is helping?" labels={issue.labels} chosen={helpers} without={issue.assignee ? [issue.assignee.id!] : []} {...(align && { align })}
      onChoose={(person) => { if (person) change.mutate({ number: issue.number, patch: { helpers: helpers.includes(person) ? helpers.filter((h) => h !== person) : [...helpers, person] } }); }} />,
    urgent: (urgent: boolean) => change.mutate({ number: issue.number, patch: { urgent } }),
    labels: (labels: string[]) => change.mutate({ number: issue.number, patch: { labels } }),
  };
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div className="flex min-h-5 items-start gap-2"><dt className="w-[84px] shrink-0 pt-px text-meta text-faint">{name}</dt><dd className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm">{children}</dd></div>;

export function SideFacts({ issue }: Shown) {
  const nameOf = useNameOf();
  const { assign, help, urgent, labels } = useAssigning({ issue });
  const has = issue.assignee ? <><Face name={issue.assignee.name} size="small" /><span className="truncate">{nameOf(issue.assignee)}</span></> : <><NoFace size="small" /><span className="text-muted-foreground">Assign</span></>;
  return (
    <dl className="flex flex-col gap-[18px]">
      <Fact name="Status"><StatusMark status={issue.status} className="mr-0.5" />{STATUS[issue.status]}</Fact>
      <Fact name="Assigned to">{assign(<button type="button" className={flat}>{has}</button>) ?? (issue.assignee ? has : <span className="text-muted-foreground">Nobody</span>)}</Fact>
      <Fact name="Helping">{help(<button type="button" className={cn(flat, 'flex-wrap')}>{issue.helpers.length > 0 ? issue.helpers.map((h) => <span key={h.id} className="flex items-center gap-2"><Face name={h.name} size="small" />{nameOf(h)}</span>) : <span className="text-muted-foreground">Nobody</span>}</button>)}</Fact>
      <Fact name="Urgent"><button type="button" aria-pressed={issue.urgent} className={cn(flat, issue.urgent ? 'text-urgent' : 'text-muted-foreground')} onClick={() => urgent(!issue.urgent)}>{issue.urgent && <Flag className="size-3.5" />}{issue.urgent ? 'Yes' : 'No'}</button></Fact>
      <Fact name="Labels">{issue.labels.map((label) => <Badge key={label} variant="outline">{label}</Badge>)}<LabelMenu labels={issue.labels} onChange={labels} align="end" trigger={<Button variant="ghost" size="icon" className="-my-1 size-6" aria-label="Change labels"><Plus className="size-3.5" /></Button>} /></Fact>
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

const Row = ({ icon: Icon, name, children, ...props }: ComponentProps<'button'> & { icon: LucideIcon; name: string }) => (
  <button type="button" className="-mx-2 flex min-h-9 items-center gap-3 rounded-md px-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-12" {...props}>
    <Icon className="size-4 text-muted-foreground max-md:size-5" />{name}<span className="min-w-0 flex-1 truncate text-right text-meta text-muted-foreground">{children}</span><ChevronRight className="size-3.5 text-faint" />
  </button>
);
/** The rest, one below the other. */
export function MoreFacts({ issue, linkTo }: Shown & { linkTo: (issue: number) => string }) {
  const nameOf = useNameOf();
  const { help, urgent, labels } = useAssigning({ issue });
  return (
    <div className="flex flex-col">
      <LabelMenu labels={issue.labels} onChange={labels} align="end" trigger={<Row icon={Tag} name="Labels">{issue.labels.join(', ') || 'None'}</Row>} />
      {help(<Row icon={UsersRound} name="Helping">{listed(issue.helpers.map((h) => firstName({ name: nameOf(h) }))) || 'Nobody'}</Row>, 'end')}
      <label className="flex min-h-9 items-center gap-3 text-sm max-md:min-h-12"><Flag className="size-4 text-muted-foreground max-md:size-5" /><span className="flex-1">Urgent</span><Switch checked={issue.urgent} onCheckedChange={urgent} /></label>
      {issue.related.length > 0 ? (
        <Pop title="Related" showTitle align="end" trigger={<Row icon={Split} name="Related">{issue.related.map((r) => numberText(r.number)).join(', ')}</Row>}>
          {() => <div className="flex flex-col gap-3 p-4 max-md:px-5"><RelatedList issue={issue} linkTo={linkTo} /><AddRelated issue={issue} trigger={<Button variant="outline" className="self-start"><Plus />Link another issue</Button>} /></div>}
        </Pop>
      ) : <AddRelated issue={issue} trigger={<Row icon={Split} name="Related">None</Row>} />}
    </div>
  );
}
