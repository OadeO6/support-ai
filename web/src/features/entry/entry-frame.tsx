import { useEffect, type ReactNode } from 'react';

/** Sign in and joining: one narrow column, near the top on a phone so the keyboard doesn't cover it. */
export function EntryFrame({ title, about, children }: { title: string; about?: ReactNode; children: ReactNode }) {
  useEffect(() => { document.title = title; }, [title]);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[408px] flex-col justify-center gap-6 px-6 py-10 max-md:justify-start max-md:pt-16">
      <div className="flex flex-col gap-1.5"><h1 className="text-display font-semibold text-balance">{title}</h1>{about && <p className="text-body text-muted-foreground">{about}</p>}</div>
      {children}
    </main>
  );
}
