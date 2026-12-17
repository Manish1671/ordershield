import { describe, expect, it } from "vitest";
import { verificationMessage } from "./templates";

const base = {
  purpose: "verification" as const,
  brandName: "Demo Brand (synthetic)",
  customerName: "Asha Verma",
  orderNumber: "#1001",
  amountPaise: 129_900,
  paymentMethod: "COD" as const,
  requiresAddressFix: false,
  prepaidDiscountPaise: null,
  link: "http://localhost:3000/v/tok",
  expiresAt: new Date(Date.now() + 24 * 3_600_000),
};

describe("verificationMessage", () => {
  it("greets by first name and includes amount, link and validity", () => {
    const { subject, body } = verificationMessage(base);
    expect(subject).toContain("#1001");
    expect(body).toContain("Hi Asha,");
    expect(body).toContain("₹1,299");
    expect(body).toContain("http://localhost:3000/v/tok");
    expect(body).toMatch(/valid for about 24 hours/);
    expect(body).not.toContain("Pay online");
  });

  it("adds the address request and prepaid offer when asked", () => {
    const { body } = verificationMessage({
      ...base,
      requiresAddressFix: true,
      prepaidDiscountPaise: 6_500,
    });
    expect(body).toContain("delivery address");
    expect(body).toContain("save ₹65");
  });

  it("words reminders differently", () => {
    expect(verificationMessage({ ...base, purpose: "reminder" }).subject).toMatch(/^Reminder/);
  });
});
