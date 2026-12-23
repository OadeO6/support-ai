import { toast } from 'sonner';

/** One line at the bottom of the page. A new one takes the place of the last, so there is never a hidden Undo of an earlier change. */
export const say = (words: string, action?: { label: string; onClick: () => void }) => { toast(words, { id: 'said', action }); };
