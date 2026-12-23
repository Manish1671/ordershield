import type { PaymentIntentView, PublicVerificationView } from "@ordershield/shared";
import { DashboardSession, HttpError } from "./client";
import { SOCIETIES } from "./data";
import { generateOrder, parseExternalId, type Persona } from "./generator";
import { hash32, Rng } from "./random";

/**
 * How synthetic customers answer a verification link. Like the outcome model, these numbers are
 * SIMULATION ASSUMPTIONS, not market data; the platform never sees them.
 */
const BEHAVIOUR: Record<Persona, { responds: number; cancels: number; paysOnline: number }> = {
  genuine: { responds: 0.85, cancels: 0.03, paysOnline: 0.4 },
  impulsive: { responds: 0.65, cancels: 0.3, paysOnline: 0.2 },
  prankster: { responds: 0.15, cancels: 0.7, paysOnline: 0 },
  serial_refuser: { responds: 0.45, cancels: 0.35, paysOnline: 0.05 },
};

export interface CustomerDecision {
  persona: Persona;
  action: "ignore" | "cancel" | "accept";
  /** Whether an accepting customer takes a pay-online offer, if there is one. */
  paysOnline: boolean;
  /** The complete street line they give when asked to fix their address. */
  fixedLine1: string;
}

/** Deterministic answer for one synthetic order; null for orders the simulator did not create. */
export function decideResponse(externalId: string): CustomerDecision | null {
  const parsed = parseExternalId(externalId);
  if (!parsed) return null;
  // Persona does not depend on these options.
  const { persona } = generateOrder(parsed.index, {
    seed: parsed.seed,
    codShare: 0.5,
    startAt: new Date(0),
  });
  const rng = new Rng(hash32(`respond-${externalId}`));
  const b = BEHAVIOUR[persona];
  const action = !rng.chance(b.responds) ? "ignore" : rng.chance(b.cancels) ? "cancel" : "accept";
  return {
    persona,
    action,
    paysOnline: rng.chance(b.paysOnline),
    fixedLine1: `Flat ${rng.int(1, 12)}0${rng.int(1, 9)}, ${rng.pick(SOCIETIES)}`,
  };
}

interface OutboxMessage {
  body: string;
  order: { externalId: string };
}

export interface RespondSummary {
  considered: number;
  ignored: number;
  confirmed: number;
  addressFixed: number;
  paidOnline: number;
  cancelled: number;
  alreadyClosed: number;
  failed: number;
}

/** Signs in and reads the newest verification link per simulated order from the outbox. */
export async function openLinks(
  apiUrl: string,
  email: string,
  password: string,
  fetchFn: typeof fetch = fetch,
): Promise<Map<string, string>> {
  const session = new DashboardSession(apiUrl, fetchFn);
  await session.request("POST", "/auth/login", { email, password });
  const messages = await session.request<OutboxMessage[]>("GET", "/messages?limit=200");
  const links = new Map<string, string>();
  for (const m of messages) {
    const token = /\/v\/([\w-]+)/.exec(m.body)?.[1];
    if (token && !links.has(m.order.externalId)) links.set(m.order.externalId, token);
  }
  return links;
}

/** Plays the customers: opens each link and confirms, fixes the address, pays or cancels. */
export async function respondToLinks(
  apiUrl: string,
  links: Map<string, string>,
  concurrency: number,
  fetchFn: typeof fetch = fetch,
  sleep: (ms: number) => Promise<unknown> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<RespondSummary> {
  const s: RespondSummary = {
    considered: 0,
    ignored: 0,
    confirmed: 0,
    addressFixed: 0,
    paidOnline: 0,
    cancelled: 0,
    alreadyClosed: 0,
    failed: 0,
  };

  async function call<T>(token: string, path: string, body?: unknown, attempt = 0): Promise<T> {
    const res = await fetchFn(new URL(`/public/verifications/${token}${path}`, apiUrl), {
      method: body === undefined ? "GET" : "POST",
      ...(body === undefined
        ? {}
        : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
    if (res.status === 429 && attempt < 5) {
      // The API limits each address per minute; real customers would not all share one.
      await sleep((Number(res.headers.get("retry-after")) || 60) * 1000);
      return call<T>(token, path, body, attempt + 1);
    }
    const text = await res.text();
    if (!res.ok) throw new HttpError(res.status, text);
    return JSON.parse(text) as T;
  }

  async function answer(externalId: string, token: string): Promise<void> {
    const decision = decideResponse(externalId);
    if (!decision) return;
    s.considered++;
    if (decision.action === "ignore") {
      s.ignored++;
      return;
    }
    const view = await call<PublicVerificationView>(token, "");
    if (view.status !== "OPEN") {
      s.alreadyClosed++;
      return;
    }
    if (decision.action === "cancel") {
      await call(token, "/cancel", { reason: "Synthetic: changed my mind" });
      s.cancelled++;
      return;
    }
    let status: PublicVerificationView["status"] = view.status;
    if (view.requiresAddressFix) {
      const address = { ...view.address, line1: decision.fixedLine1 };
      status = (await call<PublicVerificationView>(token, "/address", address)).status;
      s.addressFixed++;
    }
    if (status !== "OPEN") return;
    if (view.prepaidDiscountPaise !== null && decision.paysOnline) {
      const intent = await call<PaymentIntentView>(token, "/pay", {});
      // Only the mock provider can be completed without a person; real checkouts stay unpaid.
      if (intent.provider === "mock") {
        const { providerOrderId } = intent;
        await call(token, "/pay/mock", { providerOrderId, outcome: "success" });
        s.paidOnline++;
        return;
      }
    }
    await call(token, "/confirm", {});
    s.confirmed++;
  }

  const queue = [...links];
  async function worker(): Promise<void> {
    for (let next = queue.shift(); next; next = queue.shift()) {
      try {
        await answer(...next);
      } catch {
        s.failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  return s;
}
