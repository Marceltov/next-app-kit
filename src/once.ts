/** The getter's answer, asked for once; a failure is not kept, so a request after a bad start tries again. */
export function once<T>(get: () => T | Promise<T>): () => Promise<T> {
  let kept: Promise<T> | null = null;
  return () => {
    if (!kept) {
      const p = (async () => get())();
      kept = p;
      p.catch(() => {
        if (kept === p) kept = null;
      });
    }
    return kept;
  };
}
