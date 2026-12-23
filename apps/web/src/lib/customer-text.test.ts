import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CUSTOMER_TEXT } from "./customer-text";

const { en, hi } = CUSTOMER_TEXT;

describe("customer page in Hindi", () => {
  it("translates every address suggestion the risk service can make", () => {
    const python = readFileSync("../../services/risk/src/ordershield_risk/address.py", "utf8");
    const codes = [...python.matchAll(/_issue\(\s*"([A-Z_]+)"/g)].map((m) => m[1]!);
    expect(codes.length).toBeGreaterThan(5);
    for (const code of codes) expect(hi.issue(code, "English"), code).not.toBe("English");
    // A suggestion added later still shows, in English.
    expect(hi.issue("SOMETHING_NEW", "English")).toBe("English");
  });

  it("keeps amounts and order numbers", () => {
    expect(hi.payNow(684_900)).toContain("₹6,849");
    expect(hi.fixText("#A-1")).toContain("#A-1");
    expect(en.confirmedCod(99_900)).toContain("₹999");
    expect(Object.keys(hi.stamp)).toEqual(Object.keys(en.stamp));
  });
});
