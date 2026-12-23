import { useSyncExternalStore } from 'react';

let now = Date.now();
const listeners = new Set<() => void>();
setInterval(() => { now = Date.now(); for (const tell of listeners) tell(); }, 60_000);
const listen = (changed: () => void) => { listeners.add(changed); return () => { listeners.delete(changed); }; };

/** The time, once a minute, so "18 min ago" stays true on a page that is left open. */
export const useNow = () => useSyncExternalStore(listen, () => now);
