import { Check, Hourglass, Lock, Plus } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { Field, Toggle } from '@/components/form';
import { Pop } from '@/components/pop';
import { contains, SearchMenu } from '@/components/search-menu';
import { NotSaved } from '@/components/states';
import { Button } from '@/components/ui/button';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { useNameOf, useProject } from '@/features/project';
import { useNow } from '@/hooks/use-now';
import type { DetailShown, FullIssue, WaitShown } from '@/lib/api';
import { dayInWords, moment } from '@/lib/time';
import { cn } from '@/lib/utils';
import { firstName, sameName } from '@/lib/words';
import { useChange, useChoices } from './data';
import { SectionHead } from './section-head';

/** Where a detail was read: a file, someone's message, or whoever typed it here. */
function Source({ detail, short }: { detail: DetailShown; short: boolean }) {
  const { timeZone } = useProject();
  const nameOf = useNameOf();
  const { source, by, at } = detail;
  if (source && 'file' in source) return source.file;
  const [who, when] = source ? [source.said, source.at] : [by, at];
  return who ? `${firstName({ name: nameOf(who) })}, ${short ? moment(when, timeZone).split(' ').slice(0, -1).join(' ').replace(/,$/, '') : moment(when, timeZone)}` : 'The assistant';
}

/** Changing one detail, giving one that is awaited, or adding one. Left empty, a new one is asked for instead. */
function DetailForm({ issue, detail, name: given = '', fixedName = false, onDone }: { issue: FullIssue; detail?: DetailShown; name?: string; fixedName?: boolean; onDone: () => void }) {
  const nameOf = useNameOf();
  const change = useChange();
  // Null until someone changes it here. Only that is sent, so nothing somebody else corrected meanwhile is put back.
  const [own, setOwn] = useState<{ name: string | null; value: string | null; team: boolean | null }>({ name: null, value: null, team: null });
  const [before] = useState(detail?.value);
  const [name, value, team] = [own.name ?? detail?.label ?? given, own.value ?? detail?.value ?? '', own.team ?? detail?.team ?? false];
  const asking = !detail && !fixedName && value.trim() === '';
  const run = (patch: Parameters<typeof change.mutate>[0]['patch'], done?: string) => change.mutate({ number: issue.number, patch, quiet: true, ...(done && { done }) }, { onSuccess: onDone });
  const save = () => (asking ? run({ waiting: { add: [{ kind: 'detail', what: name.trim() }] } }) : run({ details: { set: [{ label: name.trim(), ...(own.value !== null && { value: value.trim() }), ...(own.team !== null && { team }), ...(detail && name.trim() !== detail.label && { was: detail.label }) }] } }));
  return (
    <form className="flex flex-col gap-3.5 p-4 max-md:px-5" onSubmit={(event) => { event.preventDefault(); save(); }}>
      <Field label="Name">{(field) => <Input {...field} required maxLength={40} readOnly={fixedName} value={name} onChange={(e) => setOwn({ ...own, name: e.target.value })} />}</Field>
      <Field label="What it says" {...(asking && { help: 'Leave it empty to ask for it. The issue then waits for it.' })}>{(field) => <Input {...field} autoFocus required={!asking} maxLength={500} value={value} onChange={(e) => setOwn({ ...own, value: e.target.value })} />}</Field>
      {detail && own.value !== null && detail.value !== before && <p role="status" className="text-meta text-muted-foreground">Somebody changed this while you were writing. It now says “{detail.value}”.</p>}
      {detail?.confirmedBy ? <p className="flex items-center gap-1.5 text-meta text-muted-foreground"><Check className="size-3.5" />{nameOf(detail.confirmedBy)} confirmed this</p>
        : detail && value === detail.value && <Button type="button" variant="link" size="text" className="self-start" onClick={() => run({ details: { confirm: [detail.label] } })}><Check />Confirm that this is right</Button>}
      {!asking && <Toggle label="Only for the team" help="The assistant never says it in a chat" checked={team} onCheckedChange={(on) => setOwn({ ...own, team: on })} />}
      {change.error && <NotSaved>{change.error.message}</NotSaved>}
      <div className="flex items-center justify-end gap-2 border-t pt-3.5">
        {detail && <Button type="button" variant="ghost" className="mr-auto" onClick={() => run({ details: { remove: [detail.label] } }, `“${detail.label}” removed`)}>Remove</Button>}
        <Button type="submit" disabled={change.isPending}>{asking ? 'Ask for it' : 'Save'}</Button>
      </div>
    </form>
  );
}

/** Fills in a detail that is awaited. */
export const GiveDetail = ({ issue, wait, trigger }: { issue: FullIssue; wait: WaitShown; trigger: ReactElement }) => (
  <Pop title={wait.what} trigger={trigger} align="end">{(close) => <DetailForm issue={issue} name={wait.what} fixedName onDone={close} />}</Pop>
);

/** Names used before come first, so the same thing keeps one name in the whole project. */
function AddDetail({ issue, trigger }: { issue: FullIssue; trigger: ReactElement }) {
  const [name, setName] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const { data } = useChoices();
  const typed = search.trim();
  const known = (data?.detailLabels ?? []).filter(({ label }) => !issue.details.some((d) => sameName(d.label, label)) && !issue.waiting.some((w) => sameName(w.what, label)));
  return (
    <Pop title="Add a detail" align="end" trigger={trigger} onOpenChange={() => { setName(null); setSearch(''); }}>
      {(close) => (name !== null ? <DetailForm issue={issue} name={name} onDone={close} /> : (
        <SearchMenu placeholder="Name of the detail" search={search} onSearch={setSearch} filter={(value, words) => (value.startsWith('new ') ? 1 : contains(value, words))}>
          {known.length > 0 && <CommandGroup heading="Used before">{known.map(({ label, issues }) => <CommandItem key={label} value={label} onSelect={() => setName(label)}><span className="truncate">{label}</span><span className="ml-auto text-meta text-faint">{issues} {issues === 1 ? 'issue' : 'issues'}</span></CommandItem>)}</CommandGroup>}
          {typed && !known.some((k) => sameName(k.label, typed)) && <CommandGroup><CommandItem value={`new ${typed}`} onSelect={() => setName(typed)}><Plus />New detail called “{typed}”</CommandItem></CommandGroup>}
          {!typed && known.length === 0 && <p className="px-2.5 py-2 text-sm text-muted-foreground">Type a name, such as “Order number”</p>}
        </SearchMenu>
      ))}
    </Pop>
  );
}

/** The facts of this one issue. No name is decided beforehand: they come from what people say. */
export function Details({ issue, narrow }: { issue: FullIssue; narrow: boolean }) {
  const { timeZone } = useProject();
  const nameOf = useNameOf();
  const now = useNow();
  const missing = issue.waiting.filter((w) => w.kind === 'detail');
  const found = issue.details.some((d) => d.source);
  const row = cn('flex w-full gap-3 rounded-md px-2 py-[7px] text-left text-sm outline-none', narrow ? 'flex-wrap items-baseline gap-y-0.5' : 'items-center');
  const label = cn('shrink-0 text-muted-foreground', narrow ? 'flex-1 text-meta' : 'w-[170px]');
  return (
    <section aria-label="Details" className="flex flex-col gap-2">
      <SectionHead title="Details" note={found ? 'Found in the conversation' : undefined} add={(trigger) => <AddDetail issue={issue} trigger={trigger} />} addLabel="Add a detail" narrow={narrow} />
      <div className="-mx-2 flex flex-col">
        {issue.details.map((detail) => (
          <Pop key={detail.label} title={detail.label} trigger={(
            <button type="button" className={cn(row, 'hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 aria-expanded:bg-muted')}>
              <span className={label}>{detail.label}</span>
              <span className={cn('flex min-w-0 flex-1 flex-wrap items-center gap-x-2', narrow && 'order-last basis-full')}>
                <span className="min-w-0 break-words">{detail.value}</span>
                {detail.confirmedBy && <span className="flex items-center gap-1 text-meta text-muted-foreground"><Check className="size-3.5" />{narrow ? firstName({ name: nameOf(detail.confirmedBy) }) : `${firstName({ name: nameOf(detail.confirmedBy) })} confirmed this`}</span>}
                {detail.team && <span className="flex items-center gap-1 text-meta text-muted-foreground"><Lock className="size-3.5" />Only for the team</span>}
              </span>
              <span className="max-w-[40%] shrink-0 truncate text-meta text-faint"><Source detail={detail} short={narrow} /></span>
            </button>
          )}>{(close) => <DetailForm issue={issue} detail={detail} onDone={close} />}</Pop>
        ))}
        {missing.map((wait) => (
          <GiveDetail key={wait.what} issue={issue} wait={wait} trigger={(
            <button type="button" className={cn(row, 'hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 aria-expanded:bg-muted')}>
              <span className={label}>{wait.what}</span>
              <span className={cn('flex min-w-0 flex-1 items-center gap-2 text-faint', narrow && 'order-last basis-full')}><Hourglass className="size-3.5" />Still needed{wait.lastAsked && `. Asked ${firstName({ name: nameOf(wait.who) })} ${dayInWords(wait.lastAsked, timeZone, now)}`}</span>
            </button>
          )} />
        ))}
        {issue.details.length + missing.length === 0 && <p className="px-2 text-sm text-faint">None yet</p>}
      </div>
    </section>
  );
}
