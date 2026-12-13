/** Restore browser state in a microtask after the effect has been committed. */
export function deferBrowserRead(read: () => void): () => void {
  let cancelled = false;
  queueMicrotask(() => {
    if (!cancelled) read();
  });
  return () => { cancelled = true; };
}
