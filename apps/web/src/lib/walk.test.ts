import { describe, expect, it } from "vitest";
import { walk } from "./walk";

describe("walk", () => {
  it.each([
    ["/dashboard", "/orders", "on"],
    ["/settings", "/rules", "back"],
    ["/orders", "/orders/abc", "on"],
    ["/orders/abc", "/orders", "back"],
    ["/orders/abc", "/messages", "on"],
    ["/orders/abc", "/orders/def", null],
  ] as const)("from %s to %s", (from, to, way) => expect(walk(from, to)).toBe(way));
});
