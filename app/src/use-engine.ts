import { type DependencyList, useEffect, useState } from "react";

export type Loaded<T> = {
  value: T | null;
  error: string | null;
  set: (value: T) => void;
};

/**
 * Asks the engine for something whenever `deps` change, and keeps the answer or the error. `load`
 * is null while nothing should be asked. An answer that arrives after `deps` changed again is
 * dropped. With `clearOnReload`, the old answer disappears while the new one loads.
 */
export function useEngine<T>(
  load: (() => Promise<T>) | null,
  deps: DependencyList,
  { clearOnReload = false }: { clearOnReload?: boolean } = {},
): Loaded<T> {
  const [value, setValue] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!load) return;
    let current = true;
    if (clearOnReload) setValue(null);
    load().then(
      (loaded) => {
        if (!current) return;
        setValue(loaded);
        setError(null);
      },
      (err: unknown) => {
        if (!current) return;
        setValue(null);
        setError(String(err));
      },
    );
    return () => {
      current = false;
    };
  }, deps);

  return { value, error, set: setValue };
}
