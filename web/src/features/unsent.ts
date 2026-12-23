import { useState, useSyncExternalStore } from 'react';
import { useProject } from './project';

const kept = new Map<string, unknown>();
const listeners = new Set<() => void>();
const listen = (changed: () => void) => { listeners.add(changed); return () => { listeners.delete(changed); }; };
const keep = (key: string, value: unknown) => { if (value === undefined) kept.delete(key); else kept.set(key, value); for (const tell of listeners) tell(); };
/** On signing out. Without that they wait for the same person, because each person's are kept apart. */
export const forgetUnsent = () => { kept.clear(); for (const tell of listeners) tell(); };

/**
 * Words someone has typed and not sent. Closing the box, going to the next issue or going back doesn't lose them: the same
 * box shows them again, wherever it is. They last until the page is reloaded. The third function puts the box back to empty.
 */
export function useUnsent<T>(name: string, empty: T): [T, (next: T | ((now: T) => T)) => void, () => void] {
  const { id, me } = useProject();
  const key = `${id} ${me.id} ${name}`;
  const [nothing] = useState(() => empty);
  const read = () => (kept.has(key) ? kept.get(key) as T : nothing);
  return [useSyncExternalStore(listen, read), (next) => keep(key, next instanceof Function ? next(read()) : next), () => keep(key, undefined)];
}
