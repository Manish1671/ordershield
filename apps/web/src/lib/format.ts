/** ₹ amount from paise, Indian digit grouping ("₹1,29,900"). */
export function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
}

/** "42%" from a 0..1 fraction; "–" when there is no data (null), which is not the same as 0%. */
export function percent(value: number | null, digits = 0): string {
  return value === null ? "–" : `${(value * 100).toFixed(digits)}%`;
}

/** Compact count with Indian grouping. */
export function count(n: number): string {
  return n.toLocaleString("en-IN");
}

/** "SCREAMING_CASE" → "Screaming case". */
export function humanize(value: string): string {
  const s = value.replaceAll("_", " ").replaceAll(".", " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "12 Dec" from a calendar day ("2026-12-12") or a timestamp, in India time. */
export function shortDate(value: string): string {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
}
