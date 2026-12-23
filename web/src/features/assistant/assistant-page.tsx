import { ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router';
import { OutOfDate } from '@/components/states';
import { Button } from '@/components/ui/button';
import { useProject } from '@/features/project';
import { Conversation } from './conversation';
import { DraftBox, draftTitle } from './draft';
import { FindMessage } from './find-message';

/** The admin and the assistant, alone. Everything about how it works is asked, corrected and worked out here. */
export function AssistantPage() {
  const { id, me, draft, connected } = useProject();
  const [reviewing, setReviewing] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { document.title = 'Assistant'; }, []);
  if (!me.admin) return <Navigate to={`/p/${id}`} replace />;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 pr-3 pl-5 max-md:pr-1 max-md:pl-4">
        <h1 className="flex-1 text-title font-semibold">Assistant</h1>
        {draft > 0 && <Button variant="ghost" className="rounded-full bg-assistant-tint text-meta text-assistant hover:bg-assistant-tint hover:text-foreground" onClick={() => setReviewing(true)}>{draftTitle(draft)}<ChevronRight className="size-3.5" /></Button>}
        <FindMessage log={log} />
      </header>
      {!connected && <OutOfDate />}
      <Conversation log={log} />
      {reviewing && <DraftBox onClose={() => setReviewing(false)} />}
    </div>
  );
}
