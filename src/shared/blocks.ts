/** Opens or closes a fenced piece of text. */
export const FENCE = /^\s*(```+|~~~+)/;
/** Blocks between empty lines, in order, each exactly as it was written. A fenced piece of text stays whole, with the empty lines in it. */
export function blocks(content: string): string[] {
  const found: string[] = [];
  let lines: string[] = [];
  let fence: string | undefined;
  const end = () => { if (lines.length) found.push(lines.join('\n').trimEnd()); lines = []; };
  for (const line of content.replace(/\r/g, '').split('\n')) {
    if (!fence && !line.trim()) { end(); continue; }
    lines.push(line);
    const mark = line.match(FENCE)?.[1]?.slice(0, 3);
    if (mark) fence = fence === undefined ? mark : fence === mark ? undefined : fence;
  }
  end();
  return found;
}
