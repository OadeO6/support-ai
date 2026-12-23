// The server tells what happened in the same words, and compares names the same way, so these are its own.
export { firstName, listed, sameName } from '../../../src/shared/names.ts';

/** '#042' */
export const numberText = (n: number) => `#${String(n).padStart(3, '0')}`;
/** Up to two letters for the circle that stands for someone. */
export const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  return [words[0], words.length > 1 ? words.at(-1) : undefined].map((w) => [...(w?.match(/[\p{L}\p{N}]/u)?.[0] ?? '')][0] ?? '').join('').toUpperCase() || '?';
};
export const lowerFirst = (text: string) => (/^\p{Lu}\p{Ll}/u.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text);
