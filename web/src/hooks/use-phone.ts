import { useSyncExternalStore } from 'react';

const query = window.matchMedia('(width < 48rem)');
const listen = (changed: () => void) => { query.addEventListener('change', changed); return () => query.removeEventListener('change', changed); };

/** Where menus slide up from the bottom and the issue fills the screen. The same width as Tailwind's `md`. */
export const usePhone = () => useSyncExternalStore(listen, () => query.matches);
