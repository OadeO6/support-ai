import { Flag, Hourglass, Paperclip, Tag, UserRound, X } from 'lucide-react';
import { useState, type ComponentProps, type ReactElement } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Box } from '@/components/box';
import { Face } from '@/components/person';
import { Pop } from '@/components/pop';
import { SearchMenu } from '@/components/search-menu';
import { NotSaved } from '@/components/states';
import { Button } from '@/components/ui/button';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { useNameOf, useProject } from '@/features/project';
import type { Who } from '@/lib/api';
import { cn } from '@/lib/utils';
import { firstName, numberText } from '@/lib/words';
import { AssignMenu } from './assign-menu';
import { PickFiles } from './attachments';
import { useAddFiles, useAssignable, useCreateIssue, useReporters } from './data';
import { LabelMenu } from './label-menu';

const Chip = ({ on = false, className, ...props }: ComponentProps<'button'> & { on?: boolean }) => <button type="button" className={cn('flex h-7 max-w-full items-center gap-1.5 rounded-full border border-input px-2.5 text-meta outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 max-md:h-10', on ? 'text-foreground' : 'text-muted-foreground', className)} {...props} />;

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
            {typed && !data.some((who) => who.name.toLowerCase() === typed.toLowerCase()) && <CommandItem value={typed} onSelect={() => { onChoose({ id: null, name: typed }); close(); }}><UserRound />Someone called {typed}</CommandItem>}
          </CommandGroup>
        </SearchMenu>
      )}
    </Pop>
  );
}

/** Only the title has to be there. `mine` starts it with whoever is signed in. */
export function NewIssueBox({ mine = false, onClose }: { mine?: boolean; onClose: () => void }) {
  const { id, me } = useProject();
  const nameOf = useNameOf();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reporter, setReporter] = useState<Who>({ id: me.id, name: me.name });
  const [assignee, setAssignee] = useState<string | null>(mine ? me.id : null);
  const [labels, setLabels] = useState<string[]>([]);
  const [urgent, setUrgent] = useState(false);
  const [needed, setNeeded] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const { data: team = [] } = useAssignable([], true);
  const create = useCreateIssue();
  const addFiles = useAddFiles();
  const has = team.find((p) => p.id === assignee) ?? (assignee === me.id ? me : undefined);
  const save = () => create.mutate({
    title: title.trim(), ...(description.trim() && { description }), ...(labels.length && { labels }), ...(urgent && { urgent }), ...(assignee && { assignee }), ...(reporter.id !== me.id && { reporter }),
    ...(needed?.trim() && { waiting: [{ kind: 'other', what: needed.trim(), who: null }] }),
  }, { onSuccess: ({ number }) => {
    if (files.length > 0) addFiles.mutate({ number, files });
    toast(`${numberText(number)} created`, { action: { label: 'Open', onClick: () => void navigate(`/p/${id}/issues/${number}`) } });
    onClose();
  } });
  return (
    <Box title="New issue" open onClose={onClose} className="top-[17%] translate-y-0 sm:max-w-[640px]">
      <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); save(); }} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && title.trim()) { e.preventDefault(); save(); } }}>
        <input autoFocus required maxLength={200} aria-label="Title" placeholder="What is wrong, in a few words" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bg-transparent text-title font-semibold outline-none placeholder:text-faint" />
        <textarea aria-label="Description" placeholder="What the problem is, so that someone who wasn't there understands it" rows={4} maxLength={6000} value={description} onChange={(e) => setDescription(e.target.value)} className="field-sizing-content max-h-[40dvh] min-h-24 w-full resize-none bg-transparent text-body outline-none placeholder:text-faint" />
        <div className="flex flex-wrap gap-2">
          <ReporterMenu reporter={reporter} onChoose={setReporter} trigger={<Chip on><Face name={reporter.name} size="small" /><span className="truncate">Reported by {reporter.id === me.id ? 'you' : nameOf(reporter)}</span></Chip>} />
          <AssignMenu placeholder="Assign to..." labels={labels} chosen={assignee ? [assignee] : []} nobody={assignee !== null} onChoose={setAssignee} trigger={<Chip on={has !== undefined}>{has ? <><Face name={has.name} size="small" />{firstName({ name: nameOf(has) })}</> : <><UserRound className="size-3.5" />Assign</>}</Chip>} />
          <LabelMenu labels={labels} onChange={setLabels} trigger={<Chip on={labels.length > 0}><Tag className="size-3.5" /><span className="truncate">{labels.join(', ') || 'Label'}</span></Chip>} />
          <Chip on={urgent} aria-pressed={urgent} className={urgent ? 'border-urgent text-urgent' : undefined} onClick={() => setUrgent(!urgent)}><Flag className="size-3.5" />Urgent</Chip>
          {needed === null ? <Chip onClick={() => setNeeded('')}><Hourglass className="size-3.5" />Waiting for</Chip> : (
            <span className="flex h-7 items-center gap-1.5 rounded-full border border-input pr-1 pl-2.5 text-meta focus-within:border-ring max-md:h-10"><Hourglass className="size-3.5" />
              <input autoFocus aria-label={`What it waits for, from ${reporter.name}`} placeholder={`What from ${firstName(reporter)}?`} maxLength={200} value={needed} onChange={(e) => setNeeded(e.target.value)} className="w-40 bg-transparent outline-none placeholder:text-faint" />
              <button type="button" aria-label="It waits for nothing" className="flex size-5 items-center justify-center rounded-full hover:bg-muted max-md:size-8" onClick={() => setNeeded(null)}><X className="size-3.5" /></button></span>
          )}
        </div>
        {files.length > 0 && <ul className="flex flex-wrap gap-2 text-meta text-muted-foreground">{files.map((file, i) => <li key={`${file.name} ${i}`} className="flex items-center gap-1 rounded-md bg-quiet py-0.5 pr-0.5 pl-2">{file.name}<button type="button" aria-label={`Leave out ${file.name}`} className="flex size-5 items-center justify-center rounded-sm hover:bg-muted max-md:size-9" onClick={() => setFiles(files.filter((f) => f !== file))}><X className="size-3.5" /></button></li>)}</ul>}
        {create.error && <NotSaved>{create.error.message}</NotSaved>}
        <div className="-mx-5 mt-2 -mb-5 flex items-center gap-2 border-t px-3 py-2.5 max-md:mb-0 max-md:px-5">
          <PickFiles onPick={(picked) => setFiles([...files, ...picked])} trigger={<Button type="button" variant="ghost" size="icon" aria-label="Add files"><Paperclip /></Button>} />
          <span className="flex-1" /><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" disabled={create.isPending || !title.trim()}>Create issue</Button>
        </div>
      </form>
    </Box>
  );
}
