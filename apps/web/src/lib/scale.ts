/** Round axis ticks from 0 to at least `max`: whole numbers in steps of 1, 2 or 5 × 10ⁿ. */
export function niceTicks(max: number, count = 4): number[] {
  const rough = Math.max(1, max) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? rough);
  const ticks = [0];
  while (ticks[ticks.length - 1]! < max) ticks.push(ticks.length * step);
  return ticks;
}

/** Which of `steps` equal shades a value falls in (1 = lightest); 0 stays in the lightest. */
export function shade(value: number, max: number, steps = 5): number {
  if (max <= 0) return 1;
  return Math.min(steps, Math.max(1, Math.ceil((value / max) * steps)));
}
