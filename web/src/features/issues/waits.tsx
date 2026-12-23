import { useId, useState, type ReactElement } from 'react';
import { Actions, Field, Toggle } from '@/components/form';
import { Pop } from '@/components/pop';
import { NotSaved } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useNameOf } from '@/features/project';
import type { FullIssue, WaitShown } from '@/lib/api';
import { sameName } from '@/lib/words';
import { useAssignable, useChange } from './data';
import { GiveDetail } from './details';
import { SectionHead } from './section-head';
import { useAsked, Waited } from './waiting-list';

/** Somebody on the team, whoever reported it, or just words such as "the bank". */
function WaitForm({ issue, onDone }: { issue: FullIssue; onDone: () => void }) {
  const names = useId();
  const { data: team = [] } = useAssignable([], true);
  const change = useChange();
  const [who, setWho] = useState('');
  const [what, setWhat] = useState('');
  const [approval, setApproval] = useState(false);
  const people = [...(team.some((p) => p.id === issue.reporter.id) || !issue.reporter.id ? [] : [{ id: issue.reporter.id, name: issue.reporter.name }]), ...team];
  const add = () => change.mutate({ number: issue.number, quiet: true, patch: { waiting: { add: [{ kind: approval ? 'approval' : 'other', what: what.trim(), who: people.find((p) => sameName(p.name, who))?.id ?? who.trim() }] } } }, { onSuccess: onDone });
  return (
    <form className="flex flex-col gap-3.5 p-4 max-md:px-5" onSubmit={(event) => { event.preventDefault(); add(); }}>
      <Field label="Waiting for">{(field) => <Input {...field} autoFocus required maxLength={100} list={names} placeholder="Someone, or words such as “the bank”" value={who} onChange={(e) => setWho(e.target.value)} />}</Field>
      <datalist id={names}>{people.map((p) => <option key={p.id} value={p.name} />)}</datalist>
      <Field label="What for?">{(field) => <Input {...field} required maxLength={200} value={what} onChange={(e) => setWhat(e.target.value)} />}</Field>
      <Toggle label="This is an approval" help="Adds the Needs approval tag" checked={approval} onCheckedChange={setApproval} />
      {change.error && <NotSaved>{change.error.message}</NotSaved>}
      <Actions onCancel={onDone} disabled={change.isPending}>Add</Actions>
    </form>
  );
}
export const AddWait = ({ issue, trigger }: { issue: FullIssue; trigger: ReactElement }) => <Pop title="Add something it waits for" align="end" trigger={trigger}>{(close) => <WaitForm issue={issue} onDone={close} />}</Pop>;

export function Waits({ issue, narrow }: { issue: FullIssue; narrow: boolean }) {
  const nameOf = useNameOf();
  const asked = useAsked();
  const change = useChange();
  const end = (wait: WaitShown, how: 'end' | 'approved') => change.mutate({ number: issue.number, patch: { waiting: { [how]: [wait.name] } }, done: how === 'approved' ? 'Marked approved' : `No longer waiting for “${wait.what}”` });
  return (
    <section aria-label="Waiting for" className="flex flex-col gap-3">
      <SectionHead title="Waiting for" count={narrow ? issue.waiting.length : undefined} add={(trigger) => <AddWait issue={issue} trigger={trigger} />} addLabel="Add something it waits for" narrow />
      {issue.waiting.map((wait) => (
        <div key={wait.name} className="flex flex-col gap-1">
          <div className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-sm font-medium">{nameOf(wait.who)}</span><Waited wait={wait} /></div>
          <p className="text-meta text-muted-foreground">{wait.kind === 'approval' && !/^approv/i.test(wait.what) ? `Needs approval: ${wait.what}` : wait.what}{/[.!?]$/.test(wait.what) ? '' : '.'} {asked(wait).replace(/,.*/, '')}.</p>
          <div className="flex gap-3.5 max-md:-mx-1">
            {wait.kind === 'approval' && <Button variant="link" size="text" className="text-foreground" onClick={() => end(wait, 'approved')}>Mark approved</Button>}
            {wait.kind === 'detail' && <GiveDetail issue={issue} wait={wait} trigger={<Button variant="link" size="text" className="text-foreground">Add it</Button>} />}
            <Button variant="link" size="text" onClick={() => end(wait, 'end')}>Clear</Button>
          </div>
        </div>
      ))}
      {issue.waiting.length === 0 && <p className="text-meta text-faint">{issue.approvedBy ? `Nothing. ${nameOf(issue.approvedBy)} approved it.` : 'Nothing'}</p>}
    </section>
  );
}
