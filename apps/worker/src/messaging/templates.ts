export interface VerificationMessageInput {
  purpose: "verification" | "reminder";
  brandName: string;
  customerName: string | null;
  orderNumber: string;
  amountPaise: number;
  paymentMethod: "COD" | "PREPAID";
  requiresAddressFix: boolean;
  prepaidDiscountPaise: number | null;
  link: string;
  expiresAt: Date;
}

const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: paise % 100 ? 2 : 0 })}`;

/** Plain-text body that works for WhatsApp, SMS and email alike. */
export function verificationMessage(m: VerificationMessageInput): {
  subject: string;
  body: string;
} {
  const greeting = m.customerName ? `Hi ${m.customerName.split(" ")[0]},` : "Hi,";
  const what = m.paymentMethod === "COD" ? "cash-on-delivery order" : "order";
  const lines = [
    m.purpose === "reminder"
      ? `${greeting} a reminder: your ${what} ${m.orderNumber} (${rupees(m.amountPaise)}) from ${m.brandName} is waiting for your confirmation.`
      : `${greeting} thanks for your ${what} ${m.orderNumber} (${rupees(m.amountPaise)}) from ${m.brandName}.`,
  ];
  if (m.requiresAddressFix) {
    lines.push(
      "We could not fully read your delivery address. Please check and complete it so the courier can find you.",
    );
  }
  lines.push(`Confirm, cancel or edit your order here: ${m.link}`);
  if (m.prepaidDiscountPaise && m.paymentMethod === "COD") {
    lines.push(`Pay online instead and save ${rupees(m.prepaidDiscountPaise)}.`);
  }
  const hours = Math.max(1, Math.round((m.expiresAt.getTime() - Date.now()) / 3_600_000));
  lines.push(`This link is valid for about ${hours} hour${hours === 1 ? "" : "s"}.`);
  return {
    subject: `${m.purpose === "reminder" ? "Reminder: " : ""}Please confirm your order ${m.orderNumber}`,
    body: lines.join("\n\n"),
  };
}
