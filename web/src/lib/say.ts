import { toast } from 'sonner';
import { Failed } from './api';

let floor: HTMLElement | null = null;
/** Given to what stands at the bottom of a page, such as a box to write in, so that the line lies above it. */
export const above = (box: HTMLElement | null) => { floor = box; return () => { floor = null; }; };

/** One line at the bottom of the page. A new one takes the place of the last, so there is never a hidden Undo of an earlier change. */
export const say = (words: string, action?: { label: string; onClick: () => void }) => {
  document.documentElement.style.setProperty('--say-above', floor ? `${Math.round(window.innerHeight - floor.getBoundingClientRect().top) + 8}px` : '');
  toast(words, { id: 'said', action });
};
/** Why something didn't work, on the same line. */
export const sayWhy = (error: unknown) => say(error instanceof Failed ? error.message : 'Something went wrong. Try again in a moment.');
