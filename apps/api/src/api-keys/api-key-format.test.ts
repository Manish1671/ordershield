import { describe, expect, it } from "vitest";
import { generateApiKey, hashApiKey, isWellFormedApiKey } from "./api-key-format";

describe("api key format", () => {
  it("generates well-formed keys whose prefix is their start", () => {
    const { key, prefix, keyHash } = generateApiKey();
    expect(isWellFormedApiKey(key)).toBe(true);
    expect(key.startsWith(`${prefix}_`)).toBe(true);
    expect(keyHash).toBe(hashApiKey(key));
    expect(keyHash).not.toContain(key);
  });

  it("generates distinct keys", () => {
    expect(generateApiKey().key).not.toBe(generateApiKey().key);
  });

  it.each(["", "osk_short", "sk_live_123", `osk_3f9a2c1b7d4e_${"a".repeat(42)}`])(
    "rejects malformed key %j",
    (key) => {
      expect(isWellFormedApiKey(key)).toBe(false);
    },
  );
});
