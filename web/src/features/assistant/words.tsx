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
    <div className="flex flex-col gap-3 text-body wrap-anywhere [&_li]:ml-5 [&_pre]:overflow-x-auto [&_ol]:list-decimal [&_ul]:list-disc">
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

/** Without the signs that only say how it is written down: a heading's "#" and the number code gives a rule. */
const asRead = (text: string) => text.replace(/^(#{1,6} |\*\*R\d+\*\* )/gm, '');
type Run = { kept: string } | { was: string; now: string };
/**
 * What changed from one text to the other. Words that stayed between two changes, but are fewer than what changed around them,
 * count as changed too. Otherwise a new sentence that shares "about" and "the" with the old one could not be read.
 */
export function changesBetween(was: string, now: string): Run[] {
  const runs: Run[] = [];
  for (const { value, added, removed } of diffWordsWithSpace(was, now)) {
    if (!added && !removed) { runs.push({ kept: value }); continue; }
    const last = runs.at(-1);
    const run = last && 'was' in last ? last : { was: '', now: '' };
    if (run !== last) runs.push(run);
    run[added ? 'now' : 'was'] += value;
  }
  const size = (run: Run | undefined) => (run && 'was' in run ? Math.max(run.was.length, run.now.length) : 0);
  for (let i = 1; i < runs.length - 1;) {
    const [before, run, after] = [runs[i - 1]!, runs[i]!, runs[i + 1]!];
    if (!('kept' in run) || !('was' in before) || !('was' in after) || run.kept.length > Math.min(size(before), size(after))) { i++; continue; }
    runs.splice(i - 1, 3, { was: before.was + run.kept + after.was, now: before.now + run.kept + after.now });
    i = Math.max(1, i - 1);
  }
  return runs;
}

/** The admin's words as they would become: taken out struck through, new ones underlined. */
export function Compared({ was, now }: { was: string; now: string }) {
  return (
    // Not "pre-wrap", which draws the line on under the space at the end of a row.
    <p className="font-document text-document break-words whitespace-pre-line">
      {changesBetween(asRead(was), asRead(now)).map((run, i) => ('kept' in run ? <span key={i}>{run.kept}</span> : (
        <span key={i}>{run.was.trim() && <Marked text={run.was} as="del" />}{run.was.trim() && run.now.trim() && !/\s$/.test(run.was) && ' '}{run.now.trim() ? <Marked text={run.now} as="ins" /> : run.now}</span>
      )))}
    </p>
  );
}
