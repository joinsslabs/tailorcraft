import { useEffect, useRef, useState } from 'react';

/** Counts from the last number shown to the new one. */
export function useCountUp(target: number) {
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const length = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 650;
    const begun = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, Math.max(0, (now - begun) / length));
      current.current = Math.round(from + (target - from) * (1 - (1 - t) ** 3));
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}
