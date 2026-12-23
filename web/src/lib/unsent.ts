import { useState } from 'react';

const kept = new Map<string, unknown>();
/** Whoever signs in next on this computer must not find them. */
export const forgetUnsent = () => kept.clear();

/**
 * Words someone has typed and not sent. Closing the box, going to the next issue or going back doesn't lose them: the same
 * box shows them again. They last until the page is reloaded. The third function puts the box back to empty.
 */
export function useUnsent<T>(key: string, empty: T): [T, (next: T | ((now: T) => T)) => void, () => void] {
  const read = () => (kept.has(key) ? kept.get(key) as T : empty);
  const [value, setValue] = useState(read);
  // What is kept is the truth, because an answer from the server can come after the box was closed.
  const change = (next: T | ((now: T) => T)) => { const now = next instanceof Function ? next(read()) : next; kept.set(key, now); setValue(() => now); };
  return [value, change, () => { kept.delete(key); setValue(() => empty); }];
}
