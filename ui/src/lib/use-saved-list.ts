import { useCallback, useEffect, useState } from "react";

export function mergeById<T extends { id: string }>(current: T[], incoming: T[], compare: (a: T, b: T) => number): T[] {
  return [...new Map([...current, ...incoming].map((item) => [item.id, item])).values()].sort(compare);
}

export function useSavedList<T extends { id: string }>(list: () => Promise<T[]>, compare: (a: T, b: T) => number) {
  const [items, setItems] = useState<T[]>([]);
  const [loadError, setLoadError] = useState(false);
  const add = useCallback((incoming: T[]) => {
    setItems((current) => mergeById(current, incoming, compare));
  }, [compare]);

  useEffect(() => {
    let cancelled = false;
    void list().then((saved) => {
      if (!cancelled) add(saved);
    }).catch(() => {
      if (!cancelled) setLoadError(true);
    });
    return () => { cancelled = true; };
  }, [list, add]);

  return { items, add, loadError };
}
