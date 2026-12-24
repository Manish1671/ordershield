const DAY_MS = 24 * 60 * 60 * 1000;
/** What the dashboard shows by default. */
const WINDOW_DAYS = 30;
const ORDERS_PER_DAY = 20;

/** How many synthetic orders bring the demo up to date, and over how many days; null if none do. */
export function fillPlan(
  newestOrder: Date | null,
  now: Date,
): { count: number; days: number } | null {
  const gap = newestOrder ? (now.getTime() - newestOrder.getTime()) / DAY_MS : WINDOW_DAYS;
  const days = Math.min(WINDOW_DAYS, gap);
  const count = Math.floor(days * ORDERS_PER_DAY);
  return count >= 5 ? { count, days } : null;
}
