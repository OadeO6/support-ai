import { ArrowUp, Paperclip, X } from 'lucide-react';
import { PickFiles } from '@/components/pick-files';
import { Button } from '@/components/ui/button';
import { useProject } from '@/features/project';
import { usePhone } from '@/hooks/use-phone';
import { useUnsent } from '@/lib/unsent';

/** Enter sends on a computer. On a phone it starts a new line, because the button is right there. */
export function WriteBox({ onSend, narrow }: { onSend: (text: string, files: File[]) => void; narrow: boolean }) {
  const phone = usePhone();
  const { id } = useProject();
  const [text, setText] = useUnsent(`${id}/assistant`, '');
  const [files, setFiles] = useUnsent<File[]>(`${id}/assistant/files`, []);
  const ready = text.trim() !== '' || files.length > 0;
  const send = () => { if (ready) { onSend(text.trim(), files); setText(''); setFiles([]); } };
  return (
    <form onSubmit={(event) => { event.preventDefault(); send(); }} className="flex flex-col gap-2 rounded-xl border border-input bg-card px-4 pt-3 pb-2.5 focus-within:border-ring max-md:rounded-3xl max-md:px-3 max-md:py-1.5">
      {files.length > 0 && <ul className="flex flex-wrap gap-2 text-meta text-muted-foreground max-md:pt-1.5">{files.map((file, i) => <li key={`${file.name} ${i}`} className="flex items-center gap-1 rounded-md bg-quiet py-0.5 pr-0.5 pl-2">{file.name}<button type="button" aria-label={`Leave out ${file.name}`} className="flex size-5 items-center justify-center rounded-sm hover:bg-muted max-md:size-9" onClick={() => setFiles(files.filter((f) => f !== file))}><X className="size-3.5" /></button></li>)}</ul>}
      <div className="flex flex-col gap-2 max-md:flex-row max-md:items-end">
        <textarea data-write aria-label="Message to the assistant" placeholder={phone || narrow ? 'Write to the assistant' : 'Ask what happened, correct it, or tell it what you want'} rows={1} maxLength={20_000} value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && (e.ctrlKey || e.metaKey || (!e.shiftKey && !phone))) { e.preventDefault(); send(); } }}
          className="field-sizing-content max-h-[35dvh] w-full min-w-0 resize-none bg-transparent text-body outline-none placeholder:text-faint max-md:flex-1 max-md:px-1.5 max-md:py-2.5" />
        <div className="flex items-center justify-between max-md:gap-1">
          <PickFiles onPick={(picked) => setFiles([...files, ...picked])} trigger={<Button type="button" variant="ghost" size="icon" className="-ml-2 max-md:ml-0" aria-label="Add files"><Paperclip /></Button>} />
          <Button type="submit" size="icon" className="max-md:rounded-full" disabled={!ready} aria-label="Send"><ArrowUp /></Button>
        </div>
      </div>
    </form>
  );
}
