import { useId, type ComponentProps, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';

type FieldProps = { id: string; 'aria-describedby': string | undefined; 'aria-invalid': true | undefined };
/** A name, the thing to fill in, and a line of help or what is wrong with it, tied together for screen readers. */
export function Field({ label, help, error, children }: { label: string; help?: ReactNode; error?: string | undefined; children: (field: FieldProps) => ReactNode }) {
  const id = useId();
  const note = error ?? help;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-meta font-medium text-muted-foreground">{label}</label>
      {children({ id, 'aria-describedby': note ? `${id}-note` : undefined, 'aria-invalid': error ? true : undefined })}
      {note && <p id={`${id}-note`} role={error ? 'alert' : undefined} className={error ? 'text-meta text-destructive' : 'text-meta text-faint'}>{note}</p>}
    </div>
  );
}

/** Something that is on or off, with a line saying what that does. */
export function Toggle({ label, help, ...props }: ComponentProps<typeof Switch> & { label: string; help?: string }) {
  const id = useId();
  return (
    <div className="flex min-h-7 items-center justify-between gap-3">
      <label htmlFor={id} className="text-sm">{label}{help && <span className="block text-meta text-faint">{help}</span>}</label>
      <Switch id={id} {...props} />
    </div>
  );
}

/** The buttons at the end of a form: at the right on a computer, side by side across a phone. */
export const Actions = ({ onCancel, disabled, children }: { onCancel: () => void; disabled?: boolean; /** What the main button says. */ children: ReactNode }) => (
  <div className="flex justify-end gap-2 max-md:*:flex-1">
    <Button type="button" variant="ghost" className="max-md:border-input" onClick={onCancel}>Cancel</Button>
    <Button type="submit" disabled={disabled}>{children}</Button>
  </div>
);
