import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useProject } from '@/features/project';
import { api, ask, Failed, send } from '@/lib/api';
import { say } from '@/lib/say';
import { useUnsent } from '@/lib/unsent';

const project = api.projects[':project'];

/** What was said, the latest first page and older ones on request, and what the assistant is doing now. */
export function useTalk() {
  const { id } = useProject();
  return useInfiniteQuery({
    queryKey: ['project', id, 'assistant', 'talk'],
    queryFn: ({ pageParam }) => ask(project.assistant.$get({ param: { project: id }, query: pageParam ? { before: pageParam } : {} } as never)),
    initialPageParam: '', getNextPageParam: (page) => (page.older ? page.messages[0]?.id : undefined),
    select: ({ pages }) => ({ messages: pages.toReversed().flatMap((p) => p.messages), state: pages[0]!.state, doing: pages[0]!.doing }),
  });
}
const useRefresh = () => {
  const { id } = useProject();
  const client = useQueryClient();
  return () => Promise.all([client.invalidateQueries({ queryKey: ['project', id, 'assistant'] }), client.invalidateQueries({ queryKey: ['project', id, 'about'] })]);
};

export const useFoundMessages = (text: string) => {
  const { id } = useProject();
  return useQuery({ queryKey: ['project', id, 'assistant', 'search', text], queryFn: () => ask(project.assistant.search.$get({ param: { project: id }, query: { text } } as never)), enabled: text.trim() !== '', placeholderData: keepPreviousData });
};

export type Unsent = { key: string; text: string; files: File[]; /** Why it didn't go through. Empty while it is on its way. */ problem: string | null };
/** Sending messages. One that didn't go through stays on the page, with its words, until it is sent or taken back. */
export function useWrite() {
  const { id } = useProject();
  const refresh = useRefresh();
  const [unsent, setUnsent] = useUnsent<Unsent[]>(`${id}/assistant/failed`, []);
  const go = async (message: Unsent) => {
    const { key, text, files } = message;
    setUnsent((now) => [...now.filter((m) => m.key !== key), { ...message, problem: null }]);
    const form = new FormData();
    form.set('text', text);
    for (const file of files) form.append('file', file);
    try {
      await send(`/projects/${id}/assistant`, form);
      await refresh();
      setUnsent((now) => now.filter((m) => m.key !== key));
    } catch (error) {
      setUnsent((now) => now.map((m) => (m.key === key ? { ...m, problem: !(error instanceof Failed) ? 'Something went wrong.' : error.status === 0 ? 'No connection.' : error.message } : m)));
    }
  };
  return { unsent, write: (text: string, files: File[] = []) => void go({ key: crypto.randomUUID(), text, files, problem: null }), again: (message: Unsent) => void go(message), drop: (key: string) => setUnsent((now) => now.filter((m) => m.key !== key)) };
}

export const useDraft = () => { const { id } = useProject(); return useQuery({ queryKey: ['project', id, 'assistant', 'draft'], queryFn: () => ask(project.draft.$get({ param: { project: id } })), select: (d) => d.draft }); };

const sayWhy = (error: unknown) => say(error instanceof Failed ? error.message : 'Something went wrong. Try again in a moment.');
/** One of the small actions in the conversation. What is on the page is asked for again either way, because a refusal means it was out of date. */
function useAct<T, R>(run: (id: string, input: T) => Promise<R>, done?: (result: R) => void) {
  const { id } = useProject();
  const refresh = useRefresh();
  return useMutation({ mutationFn: (input: T) => run(id, input), ...(done && { onSuccess: done }), onError: sayWhy, onSettled: () => refresh() });
}
export const useForget = () => useAct((id, item: string) => ask(project.assistant.learned[':item'].undo.$post({ param: { project: id, item } })));
export const useAnswer = () => useAct((id, { item, yes }: { item: string; yes: boolean }) => ask(project.assistant.learned[':item'].answer.$post({ param: { project: id, item }, json: { yes } })));
export const useUndoChange = () => useAct((id, { issue, entry }: { issue: number; entry: number }) => ask(project.issues[':number'].undo.$post({ param: { project: id, number: String(issue) }, json: { entry } })));
export const useAccept = () => useAct((id, stamp: string) => ask(project.draft.accept.$post({ param: { project: id }, json: { stamp } })), () => say('Accepted. It works this way from now on.'));
export const useDiscard = () => useAct((id, stamp: string) => ask(project.draft.discard.$post({ param: { project: id }, json: { stamp } })));
export function useLeaveOut() {
  const back = useAct((id, stamp: string) => ask(project.draft['put-back'].$post({ param: { project: id }, json: { stamp } })));
  return useAct((id, json: { stamp: string; path: string; index: number }) => ask(project.draft['leave-out'].$post({ param: { project: id }, json })), ({ stamp }) => say('Left out', { label: 'Undo', onClick: () => back.mutate(stamp) }));
}
export const fileAddress = (projectId: string, file: string) => `/api/projects/${projectId}/assistant/files/${file}`;
