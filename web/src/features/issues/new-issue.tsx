import { Flag, Hourglass, Paperclip, Tag, UserRound, X } from 'lucide-react';
import { useId, useState, type ComponentProps, type FormEvent, type ReactElement } from 'react';
import { useNavigate } from 'react-router';
import { Box, FullPage } from '@/components/box';
import { ChoiceRow } from '@/components/choice-row';
import { Field, Toggle } from '@/components/form';
import { Face } from '@/components/person';
import { PickFiles } from '@/components/pick-files';
import { Pop } from '@/components/pop';
import { SearchMenu } from '@/components/search-menu';
import { NotSaved } from '@/components/states';
import { Button } from '@/components/ui/button';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { useNameOf, useProject } from '@/features/project';
import { usePhone } from '@/hooks/use-width';
import type { Who } from '@/lib/api';
import { say } from '@/lib/say';
import { cn } from '@/lib/utils';
import { useUnsent } from '@/lib/unsent';
import { firstName, numberText, sameName } from '@/lib/words';
import { AssignMenu } from './assign-menu';
import { useAddFiles, useCreateIssue, useReporters } from './data';
import { LabelMenu } from './label-menu';

const Chip = ({ on = false, className, ...props }: ComponentProps<'button'> & { on?: boolean }) => <button type="button" className={cn('flex h-7 max-w-full items-center gap-1.5 rounded-full border border-input px-2.5 text-meta outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60', on ? 'text-foreground' : 'text-muted-foreground', className)} {...props} />;

/** Someone the project knows, or just a name. */
function ReporterMenu({ reporter, onChoose, trigger }: { reporter: Who; onChoose: (who: Who) => void; trigger: ReactElement }) {
  const [search, setSearch] = useState('');
  const { data = [] } = useReporters();
  const nameOf = useNameOf();
  const typed = search.trim();
  return (
    <Pop title="Who reported it?" trigger={trigger} onOpenChange={() => setSearch('')}>
      {(close) => (
        <SearchMenu placeholder="Who reported it?" search={search} onSearch={setSearch}>
          <CommandGroup>
            {data.map((who) => <CommandItem key={who.id} value={`${nameOf(who)} ${who.name} ${who.id}`} aria-checked={who.id === reporter.id} onSelect={() => { onChoose(who); close(); }}><Face name={who.name} /><span className="truncate">{nameOf(who)}</span></CommandItem>)}
            {typed && !data.some((who) => sameName(who.name, typed)) && <CommandItem value={typed} onSelect={() => { onChoose({ id: null, name: typed }); close(); }}><UserRound />Someone called {typed}</CommandItem>}
          </CommandGroup>
        </SearchMenu>
      )}
    </Pop>
  );
}

/** One thing it waits for, from whoever reported it. On a phone, where there is no room to type it in a chip. */
function NeededMenu({ from, needed, onChange, trigger }: { from: string; needed: string; onChange: (needed: string) => void; trigger: ReactElement }) {
  return (
    <Pop title="Waiting for" trigger={trigger}>
      {(close) => (
        <form className="flex flex-col gap-3.5 px-5 py-4" onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); close(); }}>
          <Field label={`What from ${from}?`}>{(field) => <Input {...field} autoFocus maxLength={200} value={needed} onChange={(e) => onChange(e.target.value)} />}</Field>
          <Button type="submit">Done</Button>
        </form>
      )}
    </Pop>
  );
}

type Unsent = { title: string; description: string; reporter: Who; assignee: Who | null; labels: string[]; urgent: boolean; needed: string | null; files: File[] };
/** Only the title has to be there. Closed by mistake, it opens again as it was; Cancel throws it away. `mine` starts it with whoever is signed in. */
export function NewIssueBox({ mine = false, onClose }: { mine?: boolean; onClose: () => void }) {
  const { id, me } = useProject();
  const nameOf = useNameOf();
  const navigate = useNavigate();
  const phone = usePhone();
  const form = useId();
  const [issue, setIssue, forget] = useUnsent<Unsent>(`${id}/new`, { title: '', description: '', reporter: { id: me.id, name: me.name }, assignee: mine ? { id: me.id, name: me.name } : null, labels: [], urgent: false, needed: null, files: [] });
  const { title, description, reporter, assignee, labels, urgent, needed, files } = issue;
  const set = (part: Partial<Unsent>) => setIssue((now) => ({ ...now, ...part }));
  const done = () => { forget(); onClose(); };
  const create = useCreateIssue();
  const addFiles = useAddFiles();
  const ready = title.trim() !== '' && !create.isPending;
  const save = () => { if (ready) void create.mutateAsync({
    title: title.trim(), ...(description.trim() && { description }), ...(labels.length && { labels }), ...(urgent && { urgent }), ...(assignee?.id && { assignee: assignee.id }), ...(reporter.id !== me.id && { reporter }),
    ...(needed?.trim() && { waiting: [{ kind: 'other', what: needed.trim(), who: null }] }),
  }).then(({ number }) => {
    if (files.length > 0) addFiles.mutate({ number, files });
    say(`${numberText(number)} created`, { label: 'Open', onClick: () => void navigate(`/p/${id}/issues/${number}`) });
    done();
  }, () => {}); };

  const from = reporter.id === me.id ? 'you' : firstName(reporter);
  const reporterMenu = (trigger: ReactElement) => <ReporterMenu reporter={reporter} onChoose={(who) => set({ reporter: who })} trigger={trigger} />;
  const assignMenu = (trigger: ReactElement) => <AssignMenu placeholder="Assign to..." labels={labels} chosen={assignee ? [assignee.id!] : []} nobody={assignee !== null} onChoose={(who) => set({ assignee: who })} trigger={trigger} />;
  const labelMenu = (trigger: ReactElement) => <LabelMenu labels={labels} onLabel={(label, on) => set({ labels: on ? [...labels, label] : labels.filter((l) => !sameName(l, label)) })} trigger={trigger} />;
  const pickFiles = (trigger: ReactElement<{ onClick?: () => void }>) => <PickFiles onPick={(picked) => set({ files: [...files, ...picked] })} trigger={trigger} />;
  const words = (
    <>
      <textarea autoFocus required rows={1} maxLength={200} aria-label="Title" placeholder="What is wrong, in a few words" value={title} onChange={(e) => set({ title: e.target.value.replace(/\n/g, ' ') })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (e.ctrlKey || e.metaKey) save(); } }} className="field-sizing-content w-full shrink-0 resize-none bg-transparent text-title font-semibold outline-none placeholder:text-faint max-md:text-display" />
      <textarea aria-label="Description" placeholder="What the problem is, so that someone who wasn't there understands it" rows={4} maxLength={6000} value={description} onChange={(e) => set({ description: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } }} className="field-sizing-content min-h-24 w-full resize-none bg-transparent text-body outline-none placeholder:text-faint max-md:flex-1 md:max-h-[40dvh]" />
      {files.length > 0 && <ul className="flex flex-wrap gap-2 text-meta text-muted-foreground">{files.map((file, i) => <li key={`${file.name} ${i}`} className="flex items-center gap-1 rounded-md bg-quiet py-0.5 pr-0.5 pl-2">{file.name}<button type="button" aria-label={`Leave out ${file.name}`} className="flex size-5 items-center justify-center rounded-sm hover:bg-muted max-md:size-9" onClick={() => set({ files: files.filter((f) => f !== file) })}><X className="size-3.5" /></button></li>)}</ul>}
      {create.error && <NotSaved>{create.error.message}</NotSaved>}
    </>
  );
  const submit = (event: FormEvent) => { event.preventDefault(); save(); };

  if (phone) {
    const row = 'min-h-[50px] rounded-none px-5';
    return (
      <FullPage title="New issue" onClose={onClose} action={<Button type="submit" form={form} disabled={!ready}>Create</Button>}>
        <form id={form} onSubmit={submit} className="flex flex-1 flex-col gap-3 px-5 pt-3 pb-5">{words}</form>
        <div className="flex flex-col divide-y border-t pb-[max(1rem,env(safe-area-inset-bottom))]">
          {reporterMenu(<ChoiceRow className={row} mark={<Face name={reporter.name} size="small" />} name="Reported by">{nameOf(reporter)}</ChoiceRow>)}
          {assignMenu(<ChoiceRow className={row} mark={<UserRound />} name="Assign">{assignee ? nameOf(assignee) : 'Nobody'}</ChoiceRow>)}
          {labelMenu(<ChoiceRow className={row} mark={<Tag />} name="Labels">{labels.join(', ') || 'None'}</ChoiceRow>)}
          <NeededMenu from={from} needed={needed ?? ''} onChange={(what) => set({ needed: what })} trigger={<ChoiceRow className={row} mark={<Hourglass />} name="Waiting for">{needed?.trim() || 'Nothing'}</ChoiceRow>} />
          {pickFiles(<ChoiceRow className={row} mark={<Paperclip />} name="Files">{files.length || 'None'}</ChoiceRow>)}
          <div className="px-5 pt-1"><Toggle label="Urgent" checked={urgent} onCheckedChange={(on) => set({ urgent: on })} /></div>
        </div>
      </FullPage>
    );
  }
  return (
    <Box title="New issue" heading="small" open onClose={onClose} className="top-[17%] translate-y-0 sm:max-w-[640px]">
      <form className="flex flex-col gap-3" onSubmit={submit}>
        {words}
        <div className="flex flex-wrap gap-2">
          {reporterMenu(<Chip on><Face name={reporter.name} size="small" /><span className="truncate">Reported by {reporter.id === me.id ? 'you' : nameOf(reporter)}</span></Chip>)}
          {assignMenu(<Chip on={assignee !== null}>{assignee ? <><Face name={assignee.name} size="small" />{firstName({ name: nameOf(assignee) })}</> : <><UserRound className="size-3.5" />Assign</>}</Chip>)}
          {labelMenu(<Chip on={labels.length > 0}><Tag className="size-3.5" /><span className="truncate">{labels.join(', ') || 'Label'}</span></Chip>)}
          <Chip on={urgent} aria-pressed={urgent} className={urgent ? 'border-urgent text-urgent' : undefined} onClick={() => set({ urgent: !urgent })}><Flag className="size-3.5" />Urgent</Chip>
          {needed === null ? <Chip onClick={() => set({ needed: '' })}><Hourglass className="size-3.5" />Waiting for</Chip> : (
            <span className="flex h-7 items-center gap-1.5 rounded-full border border-input pr-1 pl-2.5 text-meta focus-within:border-ring"><Hourglass className="size-3.5" />
              <input autoFocus aria-label={`What it waits for, from ${from}`} placeholder={`What from ${from}?`} maxLength={200} value={needed} onChange={(e) => set({ needed: e.target.value })} className="w-40 bg-transparent outline-none placeholder:text-faint" />
              <button type="button" aria-label="It waits for nothing" className="flex size-5 items-center justify-center rounded-full hover:bg-muted" onClick={() => set({ needed: null })}><X className="size-3.5" /></button></span>
          )}
        </div>
        <div className="-mx-5 mt-2 -mb-5 flex items-center gap-2 border-t px-3 py-2.5">
          {pickFiles(<Button type="button" variant="ghost" size="icon" aria-label="Add files"><Paperclip /></Button>)}
          <span className="flex-1" /><Button type="button" variant="ghost" onClick={done}>Cancel</Button><Button type="submit" disabled={!ready}>Create issue</Button>
        </div>
      </form>
    </Box>
  );
}
