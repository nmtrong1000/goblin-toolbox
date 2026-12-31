/* Most results come fast. Only a slow one is announced, so that nothing flashes. */
import { useEffect, useState } from 'react';

const slowMs = 500;

export function useSlow(busy: boolean) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => setSlow(true), slowMs);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [busy]);

  return slow;
}
