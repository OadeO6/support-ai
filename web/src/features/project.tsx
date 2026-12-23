import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { CouldntLoad, Loading } from '@/components/states';
import { api, ask, Failed, type Who } from '@/lib/api';

export const meQuery = queryOptions({ queryKey: ['me'], queryFn: () => ask(api.me.$get()) });
const projectQuery = (project: string) => queryOptions({ queryKey: ['project', project, 'about'], queryFn: () => ask(api.projects[':project'].$get({ param: { project } })) });

type Project = Awaited<ReturnType<NonNullable<ReturnType<typeof projectQuery>['queryFn']>>>;
type Value = { id: string; name: string; botName: string; me: Project['me']; /** The project's own, or undefined for the browser's. */ timeZone: string | undefined; /** How many changes the draft of the instructions holds. Only the admin is told. */ draft: number; /** False while the server can't be reached. */ connected: boolean };
const Context = createContext<Value | null>(null);
export function useProject(): Value {
  const project = use(Context);
  if (!project) throw new Error('This is only used inside a project.');
  return project;
}
/** 'You' for whoever is looking. */
export const useNameOf = () => { const { me } = useProject(); return (who: Who) => (who.id === me.id ? 'You' : who.name); };

/**
 * Hears which issues changed, wherever that happened, and asks for them again. Only while the page is in view: a browser
 * keeps at most six connections to one server, so more tabs than that would block each other.
 */
function useChanges(project: string): boolean {
  const client = useQueryClient();
  const [connected, setConnected] = useState(true);
  useEffect(() => {
    let source: EventSource | undefined;
    let lost = false;
    let again: ReturnType<typeof setTimeout> | undefined;
    const listen = () => {
      source = new EventSource(`/api/projects/${project}/changes`);
      source.addEventListener('hello', () => {
        setConnected(true);
        // Whatever happened while there was no connection was missed.
        if (lost) void client.invalidateQueries({ queryKey: ['project', project] });
        lost = false;
      });
      source.addEventListener('issues', (event) => {
        void client.invalidateQueries({ queryKey: ['project', project, 'board'] });
        for (const number of JSON.parse(event.data) as number[]) void client.invalidateQueries({ queryKey: ['project', project, 'issue', number] });
      });
      source.addEventListener('assistant', () => {
        void client.invalidateQueries({ queryKey: ['project', project, 'assistant'] });
        // It may have written or changed the draft, which the page counts.
        void client.invalidateQueries({ queryKey: ['project', project, 'about'] });
      });
      source.addEventListener('error', () => {
        lost = true; setConnected(false);
        // A browser tries again by itself when the connection breaks, but not after an answer: the access ended, or a proxy had none.
        if (source?.readyState !== EventSource.CLOSED) return;
        stop();
        void client.invalidateQueries({ queryKey: ['project', project, 'about'] });
        again = setTimeout(look, 5_000);
      });
    };
    const stop = () => { clearTimeout(again); source?.close(); source = undefined; };
    const look = () => { if (document.hidden) { stop(); lost = true; } else if (!source) listen(); };
    look();
    document.addEventListener('visibilitychange', look);
    return () => { stop(); document.removeEventListener('visibilitychange', look); };
  }, [client, project]);
  return connected;
}

export function ProjectProvider({ id, children }: { id: string; children: ReactNode }) {
  const { data, error, refetch } = useQuery(projectQuery(id));
  const connected = useChanges(id);
  const here = useLocation();
  if (error instanceof Failed && error.status === 401) return <Navigate to={`/sign-in?to=${encodeURIComponent(here.pathname + here.search)}`} replace />;
  if (error instanceof Failed && error.status === 404) return <Navigate to="/" replace />;
  if (error && !data) return <CouldntLoad what="the project" error={error} again={() => void refetch()} />;
  if (!data) return <Loading label="Loading the project" />;
  return <Context value={{ ...data, timeZone: data.timeZone ?? undefined, connected }}>{children}</Context>;
}
