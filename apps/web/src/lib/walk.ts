import { NAV } from "./nav";

const PAGES = NAV.flatMap((group) => group.items.map((item) => item.href));

/** How far down the street a page is. Going into a page, such as one order, is half a step on. */
function position(path: string): number {
  const i = PAGES.findIndex((href) => path === href || path.startsWith(`${href}/`));
  return i < 0 ? 0 : path === PAGES[i] ? i : i + 0.5;
}

/** Which way someone walks to get from one page to another. */
export function walk(from: string, to: string): "on" | "back" | null {
  const step = position(to) - position(from);
  return step > 0 ? "on" : step < 0 ? "back" : null;
}
