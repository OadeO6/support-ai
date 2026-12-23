import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router';
import { usePhone } from '@/hooks/use-phone';
import type { Sort } from './order';

export type View = 'open' | 'mine' | 'waiting';
export const FILTERS = ['label', 'assignee', 'reporter', 'waiting', 'interface', 'detail'] as const;
export const SWITCHES = ['urgent', 'approval'] as const;
export type FilterName = (typeof FILTERS)[number] | (typeof SWITCHES)[number];

/** The view, the filters and the issue that is open are in the address, so a link shows someone the same. */
export function useView() {
  const [params, setParams] = useSearchParams();
  const change = useCallback((edit: (next: URLSearchParams) => void, replace = false) => setParams((now) => { const next = new URLSearchParams(now); edit(next); return next; }, { replace }), [setParams]);
  const query = useMemo(() => Object.fromEntries([...FILTERS, ...SWITCHES].flatMap((name) => (params.has(name) ? [[name, params.getAll(name)]] : []))) as Partial<Record<FilterName, string[]>>, [params]);
  const view: View = (['mine', 'waiting'] as const).find((v) => v === params.get('view')) ?? 'open';
  return {
    view, query, filtered: Object.keys(query).length > 0, open: Number(params.get('issue')) || null,
    setView: (next: View) => change((p) => { if (next === 'open') p.delete('view'); else p.set('view', next); }),
    show: (issue: number | null) => change((p) => { if (issue === null) p.delete('issue'); else p.set('issue', String(issue)); }, params.has('issue') && issue !== null),
    toggle: (name: FilterName, value = '') => change((p) => { const had = p.getAll(name); p.delete(name); for (const v of had.includes(value) ? had.filter((v) => v !== value) : [...had, value]) p.append(name, v); }),
    drop: (name: FilterName, values: string[]) => change((p) => { const left = p.getAll(name).filter((v) => !values.includes(v)); p.delete(name); for (const v of left) p.append(name, v); }),
    clear: () => change((p) => { for (const name of [...FILTERS, ...SWITCHES]) p.delete(name); }),
    /** The rest of an address that keeps the view, without the issue beside it. */
    search: () => { const next = new URLSearchParams(params); next.delete('issue'); return next.size ? `?${next}` : ''; },
  };
}

export type Display = { layout: 'board' | 'list'; group: 'status' | 'person'; sort: Sort; resolved: boolean; closed: boolean };
/** `resolved` is empty until someone chooses: a column on the board, where dropping a card resolves it, and out of the way in a list. */
type Saved = Omit<Display, 'resolved'> & { resolved: boolean | null };
const KEY = 'issues-display';
const DEFAULT: Saved = { layout: 'board', group: 'status', sort: 'pressing', resolved: null, closed: false };
const listeners = new Set<() => void>();
let saved: Saved = read();
function read(): Saved { try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved> }; } catch { return DEFAULT; } }

/** How someone likes to look at issues. Kept in this browser, for them alone. */
export function useDisplay(): [Display, (change: Partial<Display>) => void] {
  const phone = usePhone();
  const own = useSyncExternalStore((changed) => { listeners.add(changed); return () => { listeners.delete(changed); }; }, () => saved);
  // A board needs more room than a phone has.
  const layout = phone ? 'list' : own.layout;
  return [{ ...own, layout, resolved: own.resolved ?? layout === 'board' }, (change) => {
    saved = { ...saved, ...change };
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* It lasts until the page is closed. */ }
    for (const tell of listeners) tell();
  }];
}
