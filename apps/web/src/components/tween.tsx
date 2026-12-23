"use client";

import { useEffect, useRef, useState } from "react";

/** Shows a number, and runs from the old value to the new one when it changes. */
export function Tween({
  value,
  format = (n) => String(Math.round(n)),
  ms = 500,
}: {
  value: number;
  format?: (n: number) => string;
  ms?: number;
}) {
  const [shown, setShown] = useState(value);
  const last = useRef(value);

  useEffect(() => {
    const from = last.current;
    if (from === value) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = still ? 1 : Math.min(1, Math.max(0, (now - start) / ms));
      last.current = t === 1 ? value : from + (value - from) * (1 - (1 - t) ** 3);
      setShown(last.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);

  return <>{format(shown)}</>;
}
