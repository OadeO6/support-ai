import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { usePhone } from '@/hooks/use-phone';
import { cn } from '@/lib/utils';

type Props = { title: string; /** Hidden when the content says the same. */ hideTitle?: boolean; open: boolean; onClose: () => void; className?: string; children: ReactNode };

/** Something that has to be finished or put aside first: in the middle of the page on a computer, from the bottom on a phone. */
export function Box({ title, hideTitle = false, open, onClose, className, children }: Props) {
  const phone = usePhone();
  const change = (next: boolean) => { if (!next) onClose(); };
  if (phone) {
    return (
      <Drawer open={open} onOpenChange={change} showSwipeHandle>
        <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
          <DrawerTitle className={hideTitle ? 'sr-only' : 'px-5 pt-2'}>{title}</DrawerTitle>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-5 pt-3">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent showCloseButton={false} className={cn('sm:max-w-[400px]', className)}>
        <DialogTitle className={hideTitle ? 'sr-only' : undefined}>{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
