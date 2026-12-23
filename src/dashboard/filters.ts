// Which issues a list shows. The address holds the filters, so a link shows someone the same list.
import type { Issue } from '../board/index.ts';
import { sameName, slugOf } from '../shared/names.ts';
import type { Presenter, Who } from './present.ts';

/** Several values of one filter mean "any of these". Different filters must all match. */
export type Filters = {
  label: string[];
  /** 'nobody' finds the ones without anyone. */
  assignee: string[];
  /** People and waits are matched by ID, or by name when they have none. */
  reporter: string[];
  waiting: string[];
  interface: string[];
  /** 'Room=12B', or 'Room' for any value. */
  detail: string[];
  urgent: boolean;
  approval: boolean;
};
export const NOBODY = 'nobody';

export const readFilters = (query: Record<string, string[] | undefined>): Filters => {
  const list = (name: string) => (query[name] ?? []).filter(Boolean).slice(0, 20);
  return { label: list('label'), assignee: list('assignee'), reporter: list('reporter'), waiting: list('waiting'), interface: list('interface'), detail: list('detail'), urgent: 'urgent' in query, approval: 'approval' in query };
};
export const keyOf = (who: Who) => who.id ?? who.name;

export function matcher(filters: Filters, show: Presenter) {
  const any = (wanted: string[], test: (value: string) => boolean) => wanted.length === 0 || wanted.some(test);
  return (issue: Issue): boolean => {
    const reporter = show.who(issue.submitter.id, issue.submitter.name);
    const waits = filters.waiting.length ? issue.waiting.map((w) => keyOf(w.who === null ? reporter : show.who(w.who))) : [];
    return any(filters.label, (l) => issue.labels.some((mine) => sameName(mine, l)))
      && any(filters.assignee, (a) => (a === NOBODY ? issue.assignee === null : issue.assignee === a || issue.helpers.includes(a)))
      && any(filters.reporter, (r) => keyOf(reporter) === r)
      && any(filters.waiting, (w) => waits.includes(w))
      && any(filters.interface, (i) => issue.interfaceId === i)
      && any(filters.detail, (d) => { const at = d.indexOf('='); const [label, value] = at === -1 ? [d, undefined] : [d.slice(0, at), d.slice(at + 1)]; return issue.details.some((mine) => sameName(mine.label, label) && (value === undefined || mine.value === value)); })
      && (!filters.urgent || issue.urgent) && (!filters.approval || issue.approval === 'needed');
  };
}

export type Choice = { value: string; name: string; issues: number };
/** What there is to filter by, most used first. */
export function choices(issues: Issue[], show: Presenter, interfaces: { id: string; name: string }[]) {
  const counted = (found: { value: string; name: string }[][]): Choice[] => {
    const all = new Map<string, Choice>();
    for (const list of found) for (const [value, { name }] of new Map(list.map((c) => [c.value, c]))) { const known = all.get(value); if (known) known.issues++; else all.set(value, { value, name, issues: 1 }); }
    return [...all.values()].sort((a, b) => b.issues - a.issues || a.name.localeCompare(b.name));
  };
  const person = (who: Who) => ({ value: keyOf(who), name: who.name });
  const details = new Map<string, { label: string; values: { value: string; name: string }[][] }>();
  for (const issue of issues) for (const { label, value } of issue.details) {
    const known = details.get(slugOf(label)) ?? { label, values: [] };
    known.values.push([{ value, name: value }]);
    details.set(slugOf(label), known);
  }
  const waitsFor = (issue: Issue) => issue.waiting.map((w) => person(w.who === null ? show.who(issue.submitter.id, issue.submitter.name) : show.who(w.who)));
  return {
    reporters: counted(issues.map((i) => [person(show.who(i.submitter.id, i.submitter.name))])),
    waiting: counted(issues.map(waitsFor)),
    interfaces: counted(issues.map((i) => interfaces.filter((c) => c.id === i.interfaceId).map((c) => ({ value: c.id, name: c.name })))),
    // A detail only one issue has would not narrow anything down.
    details: [...details.values()].filter((d) => d.values.length > 1).sort((a, b) => b.values.length - a.values.length).slice(0, 8).map((d) => ({ label: d.label, values: counted(d.values) })),
  };
}
