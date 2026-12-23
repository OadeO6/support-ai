import { X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { usePhone } from '@/hooks/use-phone';
import { cn } from '@/lib/utils';

type Props = { title: string; /** 'small' where the content begins with a title of its own, 'hidden' when it says the same. */ heading?: 'normal' | 'small' | 'hidden'; open: boolean; onClose: () => void; className?: string; children: ReactNode };

const HEADING = { normal: undefined, small: 'text-meta font-medium text-muted-foreground', hidden: 'sr-only' };

/** Whatever had the focus before a box opened gets it back. The box can't tell by itself, because its first field takes the focus right away. */
const useOpener = () => { const [opener] = useState(() => document.activeElement); return () => (opener instanceof HTMLElement && opener.isConnected ? opener : true); };

/** Something that has to be finished or put aside first: in the middle of the page on a computer, from the bottom on a phone. */
export function Box({ title, heading = 'normal', open, onClose, className, children }: Props) {
  const phone = usePhone();
  const opener = useOpener();
  const change = (next: boolean) => { if (!next) onClose(); };
  if (phone) {
    return (
      <Drawer open={open} onOpenChange={change} showSwipeHandle>
        <DrawerContent finalFocus={opener} className="pb-[env(safe-area-inset-bottom)]">
          <DrawerTitle className={cn('px-5 pt-2', HEADING[heading])}>{title}</DrawerTitle>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-5 pt-3">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent showCloseButton={false} finalFocus={opener} className={cn('sm:max-w-[400px]', className)}>
        <DialogTitle className={HEADING[heading]}>{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Something longer to write on a phone. It takes the whole screen with its button at the top, because the keyboard covers the lower half. */
export function FullPage({ title, action, footer, onClose, children }: { title: string; action?: ReactNode; /** Stays at the bottom while the rest is scrolled. */ footer?: ReactNode; onClose: () => void; children: ReactNode }) {
  const opener = useOpener();
  return (
    <Dialog open onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent showCloseButton={false} finalFocus={opener} className="inset-0 flex h-dvh max-w-none translate-none flex-col gap-0 rounded-none border-0 bg-background p-0">
        <header className="flex h-14 shrink-0 items-center gap-1 pr-2 pl-1">
          <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}><X className="size-5" /></Button>
          <DialogTitle className="flex-1 text-sm font-medium">{title}</DialogTitle>
          {action}
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{children}</div>
        {footer && <footer className="border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer>}
      </DialogContent>
    </Dialog>
  );
}
