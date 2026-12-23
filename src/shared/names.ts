const singular = (word: string) => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);
const wordsOf = (name: string) => (name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(singular);

/** 'Camp IDs', 'camp id' and 'camp_id' are the same name. */
export const slugOf = (name: string) => wordsOf(name).join('_');
export const sameName = (a: string, b: string) => slugOf(a) === slugOf(b);

/** Names that may mean the same: 'Payment ref' and 'Payment reference', or 'Reference' and 'Payment reference'. For a person or the AI to judge. */
export function alike(name: string, known: string[]): string[] {
  const mine = wordsOf(name);
  const near = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a)));
  return known.filter((other) => {
    const theirs = wordsOf(other);
    const [few, many] = mine.length <= theirs.length ? [mine, theirs] : [theirs, mine];
    return few.length > 0 && !sameName(name, other) && few.every((word) => many.some((w) => near(word, w)));
  }).slice(0, 3);
}

/** 'missing_camp_id' and 'missing camp id' as people would write them on a page. Names with capitals of their own are left alone. */
export const forPeople = (name: string) => {
  const text = (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(name.trim()) ? name.replaceAll('_', ' ') : name).trim().replace(/\s+/g, ' ');
  return text === text.toLowerCase() ? `${text.slice(0, 1).toUpperCase()}${text.slice(1)}` : text;
};
