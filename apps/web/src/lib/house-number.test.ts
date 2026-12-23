import { describe, expect, it } from "vitest";
import { houseNumber } from "./house-number";

describe("houseNumber", () => {
  it.each([
    ["Flat 302, Shanti Residency", "302"],
    ["B-12, Green Park", "B-12"],
    ["14/2 MG Road", "14/2"],
    ["House no. 7a", "7A"],
    ["Sector 14, House 221", "221"],
  ])("reads %s", (line, number) => expect(houseNumber(line)).toBe(number));

  it.each(["near hanuman mandir", "Lane 4, Koregaon Park", "Sector 21", "Patna 800020", ""])(
    "finds none in %j",
    (line) => expect(houseNumber(line)).toBeNull(),
  );
});
