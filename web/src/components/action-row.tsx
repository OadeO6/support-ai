import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** One thing to do, in a short menu such as "..." or the reasons for closing. */
export const ActionRow = ({ icon: Icon, children, className, ...props }: ComponentProps<'button'> & { icon?: LucideIcon; children: ReactNode }) => (
  <button type="button" className={cn('flex min-h-[34px] w-full items-center gap-2.5 rounded-md px-2.5 py-1 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent max-md:min-h-12 max-md:gap-3', className)} {...props}>
    {Icon && <Icon className="size-4 text-muted-foreground max-md:size-5" />}
    {children}
  </button>
);
