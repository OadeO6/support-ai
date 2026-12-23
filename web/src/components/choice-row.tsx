import { ChevronRight } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A row that opens something: what it is, and what is chosen now. */
export const ChoiceRow = ({ mark, name, className, children, ...props }: ComponentProps<'button'> & { mark: ReactNode; name: string }) => (
  <button type="button" className={cn('flex min-h-9 items-center gap-3 rounded-md px-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-12', className)} {...props}>
    <span className="flex w-4 shrink-0 justify-center text-muted-foreground max-md:w-5 [&>svg]:size-4 max-md:[&>svg]:size-5">{mark}</span>{name}
    <span className="min-w-0 flex-1 truncate text-right text-meta text-muted-foreground">{children}</span><ChevronRight className="size-3.5 text-faint" />
  </button>
);
