import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Failed } from '@/lib/api';

/** The shape of a list, without words. */
export const Loading = ({ label }: { label: string }) => (
  <div role="status" aria-label={label} className="flex flex-col gap-5 p-5">
    {['w-3/5', 'w-2/5', 'w-2/3', 'w-1/2'].map((width) => <div key={width} className="flex animate-pulse items-center gap-3"><span className="size-4 rounded-full bg-muted" /><span className={`h-3 rounded-sm bg-muted ${width}`} /></div>)}
  </div>
);

/** In the middle of an empty place: what is missing, and what to do about it. */
export const Message = ({ mark, title, children, actions }: { mark?: ReactNode; title: string; children?: ReactNode; actions?: ReactNode }) => (
  <div className="m-auto flex max-w-[420px] flex-col items-center gap-2 p-8 text-center text-balance">
    {mark}
    <h2 className="text-title font-semibold">{title}</h2>
    {children && <p className="text-sm text-muted-foreground">{children}</p>}
    {actions && <div className="mt-3 flex flex-wrap justify-center gap-2">{actions}</div>}
  </div>
);

export const CouldntLoad = ({ what, error, again }: { what: string; error: unknown; again: () => void }) => (
  <Message title={`Couldn't load ${what}`} actions={<Button variant="outline" onClick={again}>Try again</Button>}>{error instanceof Failed ? error.message : undefined}</Message>
);

/** Above what was loaded before, which stays on the page. */
export const OutOfDate = () => <p role="status" className="flex items-center gap-2 border-b px-5 py-2 text-sm"><TriangleAlert className="size-4" />No connection. This may be out of date.</p>;

/** Beside what was typed, which is kept. */
export const NotSaved = ({ children }: { children: ReactNode }) => <p role="alert" className="flex items-center gap-1.5 text-meta text-destructive"><TriangleAlert className="size-3.5" />{children}</p>;
