import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { Box } from '@/components/box';
import { Actions, Field } from '@/components/form';
import { CouldntLoad, Loading, NotSaved } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { meQuery } from '@/features/project';
import { ProjectMark, STATES } from '@/features/shell/project-menu';
import { api, ask, Failed } from '@/lib/api';
import { cn } from '@/lib/utils';

type Mine = { id: string; name: string; state: keyof typeof STATES; admin: boolean; open: number; waitingForYou: number; ready: boolean };
const words = (p: Mine) => [p.state === 'draft' && !p.ready ? 'Not live yet. Add a group or a private chat to publish it' : `${p.open} open`, p.waitingForYou > 0 && `${p.waitingForYou} waiting for you`, p.state === 'paused' && 'The assistant is paused'].filter(Boolean).join('. ');

/** Every project someone is on the team of, with what waits for them, so they open the right one first. */
export function Projects() {
  const { data, error, refetch } = useQuery(meQuery);
  const [making, setMaking] = useState(false);
  useEffect(() => { document.title = 'Projects'; }, []);
  if (error instanceof Failed && error.status === 401) return <Navigate to="/sign-in" replace />;
  if (error && !data) return <CouldntLoad what="your projects" error={error} again={() => void refetch()} />;
  return (
    <main className="mx-auto flex w-full max-w-[688px] flex-col gap-5 px-6 pt-24 pb-10 max-md:px-4 max-md:pt-10">
      <header className="flex items-center justify-between gap-4"><h1 className="text-display font-semibold">Projects</h1>{data?.mayCreate && <Button onClick={() => setMaking(true)}><Plus />New project</Button>}</header>
      {!data ? <Loading label="Loading your projects" /> : data.projects.length === 0 ? <p className="text-sm text-muted-foreground">{data.mayCreate ? 'There are none yet. Make one to begin.' : 'You are not on the team of any project now. Ask whoever invited you.'}</p> : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {data.projects.map((p) => (
            <li key={p.id}><Link to={`/p/${p.id}`} className="flex items-center gap-3.5 px-5 py-4 outline-none hover:bg-quiet focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset max-md:px-4">
              <ProjectMark name={p.name} current={p.state === 'published'} className="size-9 rounded-lg text-sm" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block text-meta text-faint">{words(p)}</span></span>
              <Badge variant="outline">{STATES[p.state]}</Badge><ChevronRight className="size-4 text-muted-foreground" />
            </Link></li>
          ))}
        </ul>
      )}
      {making && <NewProject from={data?.projects.filter((p) => p.admin) ?? []} onClose={() => setMaking(false)} />}
    </main>
  );
}

function NewProject({ from, onClose }: { from: Mine[]; onClose: () => void }) {
  const [name, setName] = useState('');
  const [like, setLike] = useState('');
  const group = useId();
  const client = useQueryClient();
  const navigate = useNavigate();
  const make = useMutation({ mutationFn: () => ask(api.projects.$post({ json: { name: name.trim(), ...(like && { like }) } })), onSuccess: async ({ id }) => { await client.invalidateQueries({ queryKey: meQuery.queryKey }); await navigate(`/p/${id}`); } });
  const choice = (value: string, title: string, about: string) => (
    <label key={value} className={cn('flex gap-3 rounded-lg border border-input p-3.5', like === value && 'border-foreground ring-1 ring-foreground')}><RadioGroupItem value={value} className="mt-0.5" /><span><span className="block text-sm font-medium">{title}</span><span className="block text-meta text-faint">{about}</span></span></label>
  );
  return (
    <Box title="New project" open onClose={onClose} className="sm:max-w-[440px]">
      <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); make.mutate(); }}>
        <Field label="Name">{(field) => <Input {...field} autoFocus required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        {from.length > 0 && (
          <div className="flex flex-col gap-2"><span id={group} className="text-meta font-medium text-muted-foreground">Start with</span>
            <RadioGroup aria-labelledby={group} value={like} onValueChange={(value) => setLike(value as string)} className="gap-2">
              {choice('', 'Nothing', 'You write the instructions, or work them out with the assistant')}
              {from.map((p) => choice(p.id, `The instructions of ${p.name}`, 'Not its people, chats, issues or history'))}
            </RadioGroup></div>
        )}
        {make.error && <NotSaved>{make.error.message}</NotSaved>}
        <Actions onCancel={onClose} disabled={make.isPending}>Create project</Actions>
      </form>
    </Box>
  );
}
