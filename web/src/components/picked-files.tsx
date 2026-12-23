import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Files that go with what is being written, each with a way to leave it out. */
export const PickedFiles = ({ files, onChange, className }: { files: File[]; onChange: (files: File[]) => void; className?: string }) => (files.length === 0 ? null : (
  <ul className={cn('flex flex-wrap gap-2 text-meta text-muted-foreground', className)}>
    {files.map((file, i) => (
      <li key={`${file.name} ${i}`} className="flex items-center gap-1 rounded-md bg-quiet py-0.5 pr-0.5 pl-2">{file.name}
        <button type="button" aria-label={`Leave out ${file.name}`} className="flex size-5 items-center justify-center rounded-sm hover:bg-muted max-md:size-9" onClick={() => onChange(files.filter((_, n) => n !== i))}><X className="size-3.5" /></button></li>
    ))}
  </ul>
));
