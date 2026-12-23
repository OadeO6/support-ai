import { cloneElement, useRef, type ReactElement, type ReactNode } from 'react';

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
