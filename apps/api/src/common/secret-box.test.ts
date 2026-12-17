import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SecretBox } from "./secret-box";

const key = () => randomBytes(32).toString("base64");

describe("SecretBox", () => {
  it("round-trips and never repeats a ciphertext", () => {
    const box = new SecretBox(key());
    const a = box.encrypt("whsec_abc");
    const b = box.encrypt("whsec_abc");
    expect(a).not.toBe(b);
    expect(a).not.toContain("whsec_abc");
    expect(box.decrypt(a)).toBe("whsec_abc");
  });

  it("detects tampering and a wrong key", () => {
    const box = new SecretBox(key());
    const sealed = box.encrypt("secret");
    const parts = sealed.split(".");
    const ct = Buffer.from(parts[3] as string, "base64url");
    ct[0] = (ct[0] as number) ^ 1;
    parts[3] = ct.toString("base64url");
    expect(() => box.decrypt(parts.join("."))).toThrow();
    expect(() => new SecretBox(key()).decrypt(sealed)).toThrow();
  });

  it("rejects keys that are not 32 bytes", () => {
    expect(() => new SecretBox(randomBytes(16).toString("base64"))).toThrow();
  });
});
