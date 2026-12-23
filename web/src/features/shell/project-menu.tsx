import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, useNavigate } from 'react-router';
import { Face } from '@/components/person';
import { Pop } from '@/components/pop';
import { meQuery, useProject } from '@/features/project';
import { api, ask } from '@/lib/api';
import { forgetUnsent } from '@/features/unsent';
import { cn } from '@/lib/utils';
import { initials } from '@/lib/words';

export const STATES = { draft: 'Not published', published: 'Published', paused: 'Paused', archived: 'Archived' } as const;
export const ProjectMark = ({ name, current = false, className }: { name: string; current?: boolean; className?: string }) => <span aria-hidden className={cn('flex size-[22px] shrink-0 items-center justify-center rounded-md text-xs font-medium', current ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground', className)}>{initials(name)[0]}</span>;

/** The projects someone is in, and signing out. */
export function ProjectMenu({ trigger }: { trigger: ReactElement }) {
  const { id, me } = useProject();
  const { data } = useQuery(meQuery);
  const client = useQueryClient();
  const navigate = useNavigate();
  const signOut = useMutation({ mutationFn: () => ask(api['sign-out'].$post()), onSuccess: () => { client.clear(); forgetUnsent(); void navigate('/sign-in'); } });
  const row = 'flex min-h-[34px] w-full items-center gap-2.5 rounded-md px-2.5 py-1 text-sm outline-none hover:bg-accent focus-visible:bg-accent max-md:min-h-12';
  return (
    <Pop title="Projects" trigger={trigger} className="w-[256px]">
      {(close) => (
        <div className="flex flex-col divide-y max-md:px-3 [&>*]:p-1.5">
          <div>{data?.projects.map((p) => (
            <Link key={p.id} to={`/p/${p.id}`} onClick={close} aria-current={p.id === id ? 'true' : undefined} className={row}><ProjectMark name={p.name} current={p.id === id} className="size-5" /><span className="flex-1 truncate">{p.name}</span>{p.id === id ? <Check className="size-4" /> : p.state !== 'published' && <span className="text-meta text-faint">{STATES[p.state]}</span>}</Link>
          ))}</div>
          <div><Link to="/" className={row}>All projects</Link></div>
          <div className="flex items-center"><span className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 text-sm"><Face name={me.name} /><span className="truncate">{me.name}</span></span><button type="button" onClick={() => signOut.mutate()} className={cn(row, 'w-auto text-meta text-muted-foreground')}>Sign out</button></div>
        </div>
      )}
    </Pop>
  );
}
