import { keepPreviousData, queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InferRequestType } from 'hono/client';
import { useNameOf, useProject } from '@/features/project';
import { api, ask, Failed, send, type Card, type Who } from '@/lib/api';
import { say } from '@/lib/say';
import { firstName, lowerFirst, numberText } from '@/lib/words';
import { isFinished } from './order';
import type { FilterName } from './use-view';

const project = api.projects[':project'];
const issue = project.issues[':number'];

export type Patch = InferRequestType<typeof issue.$patch>['json'];
export type NewIssue = InferRequestType<typeof project.issues.$post>['json'];

/** How many finished issues to show at least. None means those of this week. */
export type Older = { resolved: number; closed: number };
export const THIS_WEEK: Older = { resolved: 0, closed: 0 };
/** Everything on the board that matches. `query` is what the address says after the "?", without what only the page itself needs. */
export function useBoard(query: Partial<Record<FilterName, string[]>> = {}, finished = THIS_WEEK) {
  const { id } = useProject();
  return useQuery({
    queryKey: ['project', id, 'board', 'cards', query, finished],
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
export const sayWhy = (error: unknown) => { say(error instanceof Failed ? error.message : 'Something went wrong. Try again in a moment.'); };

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
      if (done && entry !== null) say(done, { label: 'Undo', onClick: () => undo.mutate({ number, entry }) });
      await refresh(number);
    },
    // The page may already show it as done, so what is true is asked for again.
    onError: (error, { number, quiet }) => { void refresh(number); if (!quiet) sayWhy(error); },
  });
}
/** Gives an issue to someone, or takes it from whoever has it. A finished one is opened again. The line at the bottom says who, so a slip is noticed in time. */
export function useAssign() {
  const { id } = useProject();
  const client = useQueryClient();
  const change = useChange();
  const nameOf = useNameOf();
  return (card: Pick<Card, 'number' | 'status'>, person: Who | null) => {
    const { number } = card;
    // Shown before the server has answered, so a card that was dropped doesn't jump back for a moment.
    client.setQueriesData<BoardData>({ queryKey: ['project', id, 'board', 'cards'] }, (data) => data && { ...data, open: data.open.map((c) => (c.number === number ? { ...c, assignee: person, status: person ? 'in_progress' : 'new' } : c)) });
    const name = person && firstName({ name: nameOf(person) });
    change.mutate({ number, patch: { assignee: person?.id ?? null, ...(person && isFinished(card) && { status: 'new' }) }, done: name ? `${numberText(number)} assigned to ${name === 'You' ? lowerFirst(name) : name}` : `Nobody has ${numberText(number)} now` });
  };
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
    mutationFn: async ({ number, files }: { number: number; files: File[] }) => {
      const refused: string[] = [];
      for (const file of files) {
        const form = new FormData(); form.set('file', file);
        await send(`/projects/${id}/issues/${number}/files`, form).catch((error) => { refused.push(`“${file.name}” was not added. ${error instanceof Failed ? error.message : ''}`.trim()); });
      }
      if (refused.length > 0) throw new Failed(400, refused.join(' '));
    },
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
