// How a description is written down. It uses nothing else, so the pages share it with the server.
import type { Written } from './api.ts';

/** A line of a checklist: what comes before the box, and what is in it. */
export const TICK = /^(\s*[-*] )\[( |x|X)\]\s+/;
export const isTick = (text: string) => TICK.test(text);

/** The description as one text. */
export const readable = (written: Written[]) => written.map(({ text }, i) => (i === 0 ? '' : isTick(text) && isTick(written[i - 1]!.text) ? '\n' : '\n\n') + text).join('');
