import { useState, type ReactElement, type ReactNode } from 'react';
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { usePhone } from '@/hooks/use-width';
import { cn } from '@/lib/utils';

type Props = {
  /** The button that opens it. */
  trigger: ReactElement;
  /** Said to screen readers, and shown on a phone where the button is out of sight. */
  title: string;
  showTitle?: boolean;
  align?: 'start' | 'center' | 'end';
  className?: string;
  /** Leave out both to let it look after itself. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: (close: () => void) => ReactNode;
};

/** Something small that opens from a button: beside it on a computer, from the bottom on a phone. */
export function Pop({ trigger, title, showTitle = false, align = 'start', className, open: given, onOpenChange, children }: Props) {
  const phone = usePhone();
  const [own, setOwn] = useState(false);
  const open = given ?? own;
  const change = (next: boolean) => { setOwn(next); onOpenChange?.(next); };
  const content = children(() => change(false));
  if (phone) {
    return (
      <Drawer open={open} onOpenChange={change} showSwipeHandle>
        <DrawerTrigger render={trigger} />
        <DrawerContent className="pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DrawerTitle className={showTitle ? 'px-5 pt-2 pb-1' : 'sr-only'}>{title}</DrawerTitle>
          {content}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger render={trigger} />
      <PopoverContent align={align} aria-label={title} className={cn(className)}>{content}</PopoverContent>
    </Popover>
  );
}
