/** A complete Node.js request; webhook-example.test.ts runs it and checks what it sends. */
export function webhookExample(apiUrl: string): string {
  return `import { createHmac } from "node:crypto";

const { ORDERSHIELD_API_KEY, ORDERSHIELD_STORE_ID, ORDERSHIELD_SECRET } = process.env;

const body = JSON.stringify({
  externalId: "order-1001",
  placedAt: new Date().toISOString(),
  paymentMethod: "COD",
  amountPaise: 249900, // ₹2,499
  customer: { name: "Asha Verma", phone: "+916026471835" },
  shippingAddress: {
    line1: "House 14, Lane 3, Kankarbagh",
    city: "Patna",
    state: "Bihar",
    pincode: "800020",
  },
  items: [{ name: "Cotton kurta", quantity: 1, unitPricePaise: 249900 }],
});

const t = Math.floor(Date.now() / 1000);
const v1 = createHmac("sha256", ORDERSHIELD_SECRET).update(\`\${t}.\${body}\`).digest("hex");

await fetch("${apiUrl}/webhooks/orders", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-api-key": ORDERSHIELD_API_KEY,
    "x-ordershield-store": ORDERSHIELD_STORE_ID,
    "x-ordershield-signature": \`t=\${t},v1=\${v1}\`,
  },
  body,
});`;
}
