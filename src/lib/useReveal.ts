import { useEffect, useState } from 'react';

/**
 * How many items of a long list to draw: a screenful at first, so a page
 * appears the moment it's opened, then all of them a beat later (the rest
 * fill in below the fold while you're looking at the top).
 */
export function useReveal(first: number): number {
  const [limit, setLimit] = useState(first);
  useEffect(() => {
    const t = setTimeout(() => setLimit(Infinity), 30);
    return () => clearTimeout(t);
  }, []);
  return limit;
}
