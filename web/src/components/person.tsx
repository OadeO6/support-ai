import { UserRound } from 'lucide-react';
import type { Who } from '@/lib/api';
import { cn } from '@/lib/utils';
import { initials } from '@/lib/words';

const SIZES = { small: 'size-[18px] text-[9px]', normal: 'size-[22px] text-[10px]', large: 'size-7 text-[11px]' };
type Size = keyof typeof SIZES;

/** The circle that stands for someone. Their name is always beside it or in its title, so it is hidden from screen readers. */
export const Face = ({ name, size = 'normal', className }: { name: string; size?: Size; className?: string }) => (
  <span aria-hidden title={name} className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-face font-medium text-face-foreground select-none', SIZES[size], className)}>{initials(name)}</span>
);
/** A dashed ring: nobody has it. */
export const NoFace = ({ size = 'normal', className }: { size?: Size; className?: string }) => (
  <span aria-hidden className={cn('inline-flex shrink-0 items-center justify-center rounded-full border-[1.2px] border-dashed border-faint text-faint', SIZES[size], className)}><UserRound className="size-1/2" /></span>
);
export const FaceOf = ({ who, size }: { who: Who | null; size?: Size }) => (who ? <Face name={who.name} size={size} /> : <NoFace size={size} />);
