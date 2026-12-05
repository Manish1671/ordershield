import { describe, expect, it } from "vitest";
import { LoginRequestSchema, SignupRequestSchema } from "./auth";

describe("SignupRequestSchema", () => {
  const valid = {
    brandName: "Acme Apparel",
    name: "Asha",
    email: "  Asha@Example.COM ",
    password: "correct-horse-battery",
  };

  it("normalizes email to trimmed lowercase", () => {
    expect(SignupRequestSchema.parse(valid).email).toBe("asha@example.com");
  });

  it("rejects passwords shorter than 12 characters", () => {
    expect(SignupRequestSchema.safeParse({ ...valid, password: "short" }).success).toBe(false);
  });

  it("rejects an invalid email", () => {
    expect(SignupRequestSchema.safeParse({ ...valid, email: "not-an-email" }).success).toBe(false);
  });
});

describe("LoginRequestSchema", () => {
  it("accepts any non-empty password", () => {
    expect(LoginRequestSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
  });
});
