import type { Who } from './api.ts';

/** '#042' */
export const numberText = (n: number) => `#${String(n).padStart(3, '0')}`;
export const firstName = (who: Pick<Who, 'name'>) => who.name.trim().split(/\s+/)[0] ?? who.name;
/** Up to two letters for the circle that stands for someone. */
export const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  return [words[0], words.length > 1 ? words.at(-1) : undefined].map((w) => [...(w?.match(/[\p{L}\p{N}]/u)?.[0] ?? '')][0] ?? '').join('').toUpperCase() || '?';
};
/** 'a, b and c' */
export const listed = (parts: string[]) => (parts.length < 2 ? parts[0] ?? '' : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);
export const lowerFirst = (text: string) => (/^\p{Lu}\p{Ll}/u.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text);
