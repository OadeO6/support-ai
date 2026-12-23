import { Maximize2, X } from 'lucide-react';
import { Link } from 'react-router';
import { AssistantMark } from '@/components/marks';
import { Button, buttonVariants } from '@/components/ui/button';
import { useProject } from '@/features/project';
import { beside } from '@/lib/beside';
import { Conversation } from './conversation';

/** The same conversation beside another page, which gets narrower so that nothing is covered. */
export function AssistantPanel({ onClose }: { onClose: () => void }) {
  const { id } = useProject();
  return (
    <aside ref={beside} tabIndex={-1} aria-label="Assistant" className="my-2 mr-2 flex w-[368px] shrink-0 flex-col overflow-hidden rounded-xl border bg-background outline-none">
      <header className="flex h-[52px] shrink-0 items-center gap-1 pr-2 pl-4">
        <AssistantMark className="size-4" /><h2 className="ml-1 flex-1 text-sm font-medium">Assistant</h2>
        <Link to={`/p/${id}/assistant`} onClick={onClose} aria-label="Open in full" className={buttonVariants({ variant: 'ghost', size: 'icon' })}><Maximize2 /></Link>
        <Button variant="ghost" size="icon" aria-label="Close the assistant" onClick={onClose}><X /></Button>
      </header>
      <Conversation narrow />
    </aside>
  );
}
