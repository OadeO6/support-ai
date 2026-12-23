import { File, FileText, Image, Mic, type LucideIcon } from 'lucide-react';
import { cloneElement, useRef, type ReactElement, type ReactNode } from 'react';
import { useProject } from '@/features/project';
import type { FileShown, FullIssue } from '@/lib/api';
import { cn } from '@/lib/utils';
import { fileAddress, useAddFiles } from './data';
import { SectionHead } from './section-head';

const kind = (mime: string): { icon: LucideIcon; unread: string | null } => (mime.startsWith('image/') ? { icon: Image, unread: null } : mime.startsWith('audio/') ? { icon: Mic, unread: 'Not listened to by the assistant' } : mime === 'application/pdf' || mime.startsWith('text/') ? { icon: FileText, unread: null } : { icon: File, unread: null });
/** A voice note's own name is only a long number. */
const nameOf = (file: FileShown) => (file.mime.startsWith('audio/') ? 'Voice note' : file.name);

/** A button that asks for files. The browser's own field for that can't be made to look like the rest. */
export function PickFiles({ trigger, onPick }: { trigger: ReactElement<{ onClick?: () => void }>; onPick: (files: File[]) => void }): ReactNode {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" multiple hidden onChange={(event) => { const files = [...event.target.files ?? []]; event.target.value = ''; if (files.length) onPick(files); }} />
      {cloneElement(trigger, { onClick: () => input.current?.click() })}
    </>
  );
}

export function Attachments({ issue, narrow }: { issue: FullIssue; narrow: boolean }) {
  const { id } = useProject();
  const add = useAddFiles();
  return (
    <section aria-label="Attachments" className="flex flex-col gap-2">
      <SectionHead title="Attachments" count={issue.attachments.length} add={(trigger) => <PickFiles trigger={trigger as ReactElement<{ onClick?: () => void }>} onPick={(files) => add.mutate({ number: issue.number, files })} />} addLabel="Add a file" narrow={narrow} />
      {add.isPending && <p role="status" className="text-meta text-faint">Adding…</p>}
      {issue.attachments.length > 0 && (
        <ul className={cn('grid gap-2.5', narrow ? 'grid-cols-1' : 'grid-cols-[repeat(auto-fill,minmax(210px,1fr))]')}>
          {issue.attachments.map((file) => {
            const { icon: Icon, unread } = kind(file.mime);
            return (
              <li key={file.id}>
                <a href={fileAddress(id, issue.number, file.id)} target="_blank" rel="noreferrer" className="flex h-full items-center gap-2.5 rounded-lg border p-2 pr-2.5 outline-none hover:bg-quiet focus-visible:ring-2 focus-visible:ring-ring/60 max-md:border-0 max-md:p-0 max-md:gap-3">
                  <span className="flex h-12 w-10 max-md:w-12 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><Icon className="size-4" /></span>
                  <span className="flex min-w-0 flex-col gap-0.5"><span className="truncate text-meta font-medium">{nameOf(file)}</span>{(file.summary ?? unread) && <span className="line-clamp-2 text-xs text-faint">{file.summary ?? unread}</span>}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
