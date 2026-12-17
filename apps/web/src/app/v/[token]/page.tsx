import type { Metadata } from "next";
import { VerifyOrder } from "./verify-order";

export const metadata: Metadata = {
  title: "Confirm your order",
  robots: { index: false, follow: false },
};

/** Public page behind the link in a customer's verification message. */
export default async function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <VerifyOrder token={token} />;
}
