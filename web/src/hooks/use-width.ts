import { useSyncExternalStore } from 'react';

const matching = (condition: string) => {
  const query = window.matchMedia(condition);
  const listen = (changed: () => void) => { query.addEventListener('change', changed); return () => query.removeEventListener('change', changed); };
  return () => useSyncExternalStore(listen, () => query.matches);
};

/** Where menus slide up from the bottom and the issue fills the screen. The same width as Tailwind's `md`. */
export const usePhone = matching('(width < 48rem)');
/** Whether there is room for something beside the page. The same width as Tailwind's `lg`. */
export const useRoomBeside = matching('(width >= 64rem)');
