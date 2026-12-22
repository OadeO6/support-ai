/** Turns what someone typed into a safe full-text query that matches any of the words. */
export const anyWord = (text: string) => (text.match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => `"${word}"`).join(' OR ');
