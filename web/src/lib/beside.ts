/** For something that opens beside the page: it takes the focus, so the keyboard goes on inside it, and gives it back when it closes. */
export const beside = (panel: HTMLElement | null) => {
  const opener = document.activeElement;
  (panel?.querySelector<HTMLElement>('[data-write]') ?? panel)?.focus({ preventScroll: true });
  return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
};
