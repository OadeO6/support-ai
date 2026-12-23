/** The words of a name, for comparing. Signs that mean something, as in "C++", "Amount (₦)" or "Room 1.2", are kept. */
const wordsOf = (name: string) => name.normalize('NFC').toLowerCase().replace(/[_\s]+|(?<=[\p{L}\p{N}])[-–](?=[\p{L}\p{N}])/gu, ' ').replace(/['’"“”‘!?()[\]{}]|(?<![\p{L}\p{N}])[.,:;]|[.,:;](?![\p{L}\p{N}])/gu, '').split(' ').filter(Boolean);

/** 'Camp ID', 'camp id' and 'camp_id' are the same name. Anything that could mean something else is not: see `alike`. */
export const slugOf = (name: string) => wordsOf(name).join('_');
export const sameName = (a: string, b: string) => slugOf(a) === slugOf(b);

/** Without accents, signs or a plural. Accents come off only where people often leave them out, because in other scripts the marks are vowels. */
const loosely = (name: string) => wordsOf(name.normalize('NFD').replace(/(?<=\p{Script=Latin}\p{M}*)\p{M}/gu, '')).map((word) => word.replace(/[^\p{L}\p{N}\p{M}]/gu, '')).filter(Boolean)
  .map((word) => (word.length > 2 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word));

/** Names that may mean the same: 'Camp IDs' and 'Camp ID', 'Payment ref' and 'Payment reference', or 'Reference' and 'Payment reference'. For a person or the AI to judge. */
export function alike(name: string, known: string[]): string[] {
  const mine = loosely(name);
  const near = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a)));
  return known.filter((other) => {
    const theirs = loosely(other);
    const [few, many] = mine.length <= theirs.length ? [mine, theirs] : [theirs, mine];
    return few.length > 0 && !sameName(name, other) && few.every((word) => many.some((w) => near(word, w)));
  }).slice(0, 3);
}

/** 'missing_camp_id' and 'missing camp id' as people would write them on a page. Names with capitals of their own are left alone. */
export const forPeople = (name: string) => {
  const text = (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(name.trim()) ? name.replaceAll('_', ' ') : name).trim().replace(/\s+/g, ' ');
  return text === text.toLowerCase() ? `${text.slice(0, 1).toUpperCase()}${text.slice(1)}` : text;
};

export const firstName = (who: { name: string }) => who.name.trim().split(/\s+/)[0] || who.name;
/** 'a, b and c' */
export const listed = (parts: string[]) => (parts.length < 2 ? parts[0] ?? '' : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);
