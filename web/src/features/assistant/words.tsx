import { diffWordsWithSpace } from 'diff';
import Markdown from 'react-markdown';
import { Link } from 'react-router';
import { useProject } from '@/features/project';
import type { Said } from '@/lib/api';
import { cn } from '@/lib/utils';

const plainly = (text: string) => text.replace(/[*_`"“”]/g, '').replace(/\s+/g, ' ').trim();

/** What the assistant wrote. Issue numbers lead to the issue. Its quotes of the admin's words say where those are. */
export function Words({ text, quotes }: Pick<Said, 'text' | 'quotes'>) {
  const { id } = useProject();
  const linked = text.replace(/(^|[\s(])#0*(\d{1,6})\b/g, (_, before: string, n: string) => `${before}[#${n.padStart(3, '0')}](/p/${id}/issues/${n})`);
  return (
    <div className="flex flex-col gap-3 text-body break-words [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc">
      <Markdown components={{
        h1: 'h3', h2: 'h3', h3: 'h3', hr: () => null, img: () => null,
        a: ({ href = '', children }) => (href.startsWith('/p/') ? <Link to={href} className="underline underline-offset-2">{children}</Link> : <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-2">{children}</a>),
        blockquote: ({ node, children }) => {
          const said = plainly(textOf(node));
          return <Quote from={quotes.find((q) => plainly(q.text).includes(said) || said.includes(plainly(q.text)))}>{children}</Quote>;
        },
      }}>{linked}</Markdown>
    </div>
  );
}
type Node = { value?: string; children?: unknown[] } | undefined;
const textOf = (node: Node): string => node?.value ?? (node?.children as Node[] | undefined)?.map(textOf).join('') ?? '';

const Quote = ({ from, children }: { from: Said['quotes'][number] | undefined; children: React.ReactNode }) => (
  <blockquote className={cn('border-l-2 border-input py-1 pl-4', from && 'font-document text-document')}>
    {children}
    {from && <footer className="mt-1 font-sans text-meta text-muted-foreground">{from.where}{from.changed && ', as it was then'}</footer>}
  </blockquote>
);

/** The line doesn't run on under the spaces around the words. */
function Marked({ text, as: Tag }: { text: string; as: 'ins' | 'del' }) {
  const [, before = '', words = '', after = ''] = text.match(/^(\s*)([\s\S]*?)(\s*)$/) ?? [];
  return <>{before}<Tag className={Tag === 'ins' ? 'text-assistant decoration-1 underline-offset-3' : 'text-faint'}>{words}</Tag>{after}</>;
}

/** The admin's words as they would become: taken out struck through, new ones underlined. Words that have little in common are shown one after the other. */
export function Compared({ was, now }: { was: string; now: string }) {
  const pieces: { value: string; added: boolean; removed: boolean }[] = [];
  for (const { value, added, removed } of diffWordsWithSpace(was, now)) {
    const [change, space] = [pieces.at(-2), pieces.at(-1)];
    // A space that is in both texts would cut a line of new words in two.
    if (change && space && !space.added && !space.removed && !space.value.trim() && (added || removed) && change.added === added && change.removed === removed) { pieces.pop(); change.value += space.value + value; }
    else pieces.push({ value, added, removed });
  }
  const kept = pieces.filter((p) => !p.added && !p.removed).reduce((sum, p) => sum + p.value.trim().length, 0);
  const shown = was && now && kept < 0.3 * Math.max(was.length, now.length) ? [{ value: was, removed: true, added: false }, { value: ' ', removed: false, added: false }, { value: now, removed: false, added: true }] : pieces;
  return (
    // Not "pre-wrap", which draws the line on under the space at the end of a row.
    <p className="font-document text-document break-words whitespace-pre-line">
      {shown.map((p, i) => (p.removed || p.added ? <Marked key={i} text={p.value} as={p.added ? 'ins' : 'del'} /> : <span key={i}>{p.value}</span>))}
    </p>
  );
}
