import { keepPreviousData, queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InferRequestType } from 'hono/client';
import { toast } from 'sonner';
import { useProject } from '@/features/project';
import { api, ask, Failed, send } from '@/lib/api';

const project = api.projects[':project'];
const issue = project.issues[':number'];

export type Patch = InferRequestType<typeof issue.$patch>['json'];
export type NewIssue = InferRequestType<typeof project.issues.$post>['json'];

/** Everything on the board that matches. `query` is what the address says after the "?", without what only the page itself needs. */
export function useBoard(query: Record<string, string[]>, finished: { resolved: number; closed: number }) {
  const { id } = useProject();
  return useQuery({
    queryKey: ['project', id, 'board', query, finished],
    queryFn: () => ask(project.board.$get({ param: { project: id }, query: { ...query, resolved: String(finished.resolved), closed: String(finished.closed) } } as never)),
    placeholderData: keepPreviousData,
  });
}
export type BoardData = NonNullable<ReturnType<typeof useBoard>['data']>;

const issueQuery = (id: string, number: number) => queryOptions({ queryKey: ['project', id, 'issue', number], queryFn: () => ask(issue.$get({ param: { project: id, number: String(number) } })) });
export const useIssue = (number: number) => useQuery(issueQuery(useProject().id, number));
/** The issue as it is on the server at this moment. */
export const useFreshIssue = () => { const { id } = useProject(); const client = useQueryClient(); return (number: number) => client.fetchQuery({ ...issueQuery(id, number), staleTime: 0 }); };

export const useChoices = (wanted = true) => { const { id } = useProject(); return useQuery({ queryKey: ['project', id, 'board', 'choices'], queryFn: () => ask(project.choices.$get({ param: { project: id } })), enabled: wanted }); };
export const useAssignable = (labels: string[], wanted: boolean) => {
  const { id } = useProject();
  return useQuery({ queryKey: ['project', id, 'board', 'assignable', labels], queryFn: () => ask(project.assignable.$get({ param: { project: id }, query: { label: labels } } as never)), enabled: wanted });
};
export const useReporters = (wanted = true) => { const { id } = useProject(); return useQuery({ queryKey: ['project', id, 'reporters'], queryFn: () => ask(project.reporters.$get({ param: { project: id } })), enabled: wanted }); };
export const useFound = (text: string) => {
  const { id } = useProject();
  return useQuery({ queryKey: ['project', id, 'board', 'find', text], queryFn: () => ask(project.find.$get({ param: { project: id }, query: { text } } as never)), enabled: text.trim() !== '', placeholderData: keepPreviousData });
};

export const useNear = (number: number) => { const { id } = useProject(); return useQuery({ queryKey: ['project', id, 'board', 'near', number], queryFn: () => ask(issue.near.$get({ param: { project: id, number: String(number) } })) }); };

/** After any change of one's own, without waiting to hear of it from the server. */
const useRefresh = () => {
  const { id } = useProject();
  const client = useQueryClient();
  return (number?: number) => Promise.all([client.invalidateQueries({ queryKey: ['project', id, 'board'] }), ...(number === undefined ? [] : [client.invalidateQueries({ queryKey: ['project', id, 'issue', number] })])]);
};
export const sayWhy = (error: unknown) => { toast(error instanceof Failed ? error.message : 'Something went wrong. Try again in a moment.'); };

/**
 * Changes one issue. With `done`, a line at the bottom says so and offers Undo for ten seconds. Errors are shown there too,
 * unless whoever asked shows them itself with `quiet`.
 */
export function useChange() {
  const { id } = useProject();
  const refresh = useRefresh();
  const undo = useUndo();
  return useMutation({
    mutationFn: ({ number, patch }: { number: number; patch: Patch; done?: string; quiet?: boolean }) => ask(issue.$patch({ param: { project: id, number: String(number) }, json: patch })),
    onSuccess: async ({ undo: entry }, { number, done }) => {
      if (done && entry !== null) toast(done, { action: { label: 'Undo', onClick: () => undo.mutate({ number, entry }) } });
      await refresh(number);
    },
    onError: (error, { quiet }) => { if (!quiet) sayWhy(error); },
  });
}
export function useUndo() {
  const { id } = useProject();
  const refresh = useRefresh();
  return useMutation({ mutationFn: ({ number, entry }: { number: number; entry: number }) => ask(issue.undo.$post({ param: { project: id, number: String(number) }, json: { entry } })), onSuccess: (_, { number }) => refresh(number), onError: sayWhy });
}
export function useAddNote() {
  const { id } = useProject();
  const refresh = useRefresh();
  return useMutation({ mutationFn: ({ number, text }: { number: number; text: string }) => ask(issue.notes.$post({ param: { project: id, number: String(number) }, json: { text } })), onSuccess: (_, { number }) => refresh(number) });
}
export function useAddFiles() {
  const { id } = useProject();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ number, files }: { number: number; files: File[] }) => { for (const file of files) { const form = new FormData(); form.set('file', file); await send(`/projects/${id}/issues/${number}/files`, form); } },
    onSettled: (_, __, { number }) => refresh(number), onError: sayWhy,
  });
}
export function useRelate() {
  const { id } = useProject();
  const refresh = useRefresh();
  return useMutation({ mutationFn: ({ number, other, linked }: { number: number; other: number; linked: boolean }) => ask(issue.related.$post({ param: { project: id, number: String(number) }, json: { number: other, linked } })), onSuccess: (_, { number }) => refresh(number), onError: sayWhy });
}
export function useCreateIssue() {
  const { id } = useProject();
  const refresh = useRefresh();
  return useMutation({ mutationFn: (json: NewIssue) => ask(project.issues.$post({ param: { project: id }, json })), onSuccess: () => refresh() });
}
export function useInvite() {
  const { id } = useProject();
  const client = useQueryClient();
  return useMutation({ mutationFn: (json: { name?: string; person?: string }) => ask(project.invite.$post({ param: { project: id }, json })), onSuccess: () => client.invalidateQueries({ queryKey: ['project', id] }) });
}
export const fileAddress = (projectId: string, number: number, file: string) => `/api/projects/${projectId}/issues/${number}/files/${file}`;
