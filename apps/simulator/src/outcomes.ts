import type { OutcomeResult, ReadyToShipOrder, ReadyToShipResponse } from "@ordershield/shared";
import { HttpError, postSigned, type SimConfig } from "./client";
import { type AddressQuality, generateOrder, parseExternalId, type Persona } from "./generator";
import { hash32, Rng } from "./random";
import type { City } from "./data";

/**
 * The simulator's hidden ground truth for delivery outcomes. These numbers are SIMULATION
 * ASSUMPTIONS (not market data): they only exist so the platform has synthetic labels to learn
 * from and to report on. The platform never sees persona, city factor or these probabilities.
 */
const PERSONA_RTO: Record<Persona, number> = {
  genuine: 0.06,
  impulsive: 0.3,
  prankster: 0.8,
  serial_refuser: 0.65,
};
const ADDRESS_FACTOR: Record<AddressQuality, number> = { good: 1, medium: 1.25, poor: 1.7 };
/** Paying upfront removes most refusals; failed deliveries for bad addresses remain. */
const PREPAID_FACTOR = 0.2;
/** A customer who fixed their address is reachable again. */
const ADDRESS_FIXED_FACTOR = 0.6;

export interface OutcomeInputs {
  persona: Persona;
  city: City;
  addressQuality: AddressQuality;
  paymentMethod: "COD" | "PREPAID";
  addressUpdated: boolean;
}

export function rtoProbability(o: OutcomeInputs): number {
  let p = PERSONA_RTO[o.persona] * o.city.rtoFactor;
  p *= o.addressUpdated ? ADDRESS_FIXED_FACTOR : ADDRESS_FACTOR[o.addressQuality];
  if (o.paymentMethod === "PREPAID") p *= PREPAID_FACTOR;
  return Math.min(0.95, Math.max(0.01, p));
}

/** Deterministic outcome for one shipped synthetic order (same order → same outcome). */
export function decideOutcome(order: ReadyToShipOrder): {
  status: "DELIVERED" | "RTO";
  persona: Persona;
  probability: number;
  occurredAt: string;
} | null {
  const parsed = parseExternalId(order.externalId);
  if (!parsed) return null;
  // Persona, city and address quality do not depend on these options.
  const generated = generateOrder(parsed.index, {
    seed: parsed.seed,
    codShare: 0.5,
    startAt: new Date(0),
  });
  const probability = rtoProbability({
    persona: generated.persona,
    city: generated.city,
    addressQuality: generated.addressQuality,
    paymentMethod: order.paymentMethod,
    addressUpdated: order.addressUpdated,
  });
  const rng = new Rng(hash32(`outcome-${order.externalId}`));
  const rto = rng.chance(probability);
  // Delivery attempts finish 2-8 days after the order (an RTO takes longer), never in the future.
  const days = rto ? rng.int(5, 12) : rng.int(2, 6);
  const at = Math.min(Date.now(), new Date(order.placedAt).getTime() + days * 86_400_000);
  return {
    status: rto ? "RTO" : "DELIVERED",
    persona: generated.persona,
    probability,
    occurredAt: new Date(at).toISOString(),
  };
}

export interface OutcomesSummary {
  considered: number;
  delivered: number;
  rto: number;
  skipped: number;
  failed: number;
  byPersona: Record<string, { delivered: number; rto: number }>;
}

async function fetchReady(
  config: SimConfig,
  cursor: string | null,
  fetchFn: typeof fetch,
): Promise<ReadyToShipResponse> {
  const url = new URL("/integrations/orders/ready-to-ship", config.apiUrl);
  url.searchParams.set("limit", "200");
  if (cursor) url.searchParams.set("cursor", cursor);
  const res = await fetchFn(url, { headers: { "x-api-key": config.apiKey } });
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, text);
  return JSON.parse(text) as ReadyToShipResponse;
}

/**
 * Acts as the courier: pulls this store's orders that are cleared to ship and reports a
 * synthetic delivered / RTO outcome for each, with bounded concurrency.
 */
export async function reportOutcomes(
  config: SimConfig,
  opts: { limit: number; concurrency: number },
  fetchFn: typeof fetch = fetch,
): Promise<OutcomesSummary> {
  const summary: OutcomesSummary = {
    considered: 0,
    delivered: 0,
    rto: 0,
    skipped: 0,
    failed: 0,
    byPersona: {},
  };
  const queue: ReadyToShipOrder[] = [];
  let cursor: string | null = null;
  do {
    const page = await fetchReady(config, cursor, fetchFn);
    queue.push(...page.items.filter((o) => o.storeId === config.storeId));
    cursor = page.nextCursor;
  } while (cursor && queue.length < opts.limit);
  const orders = queue.slice(0, opts.limit);

  let next = 0;
  async function worker() {
    while (next < orders.length) {
      const order = orders[next++] as ReadyToShipOrder;
      summary.considered++;
      const outcome = decideOutcome(order);
      if (!outcome) {
        summary.skipped++;
        continue;
      }
      try {
        await postSigned<OutcomeResult>(
          config,
          "/webhooks/outcomes",
          {
            externalId: order.externalId,
            status: outcome.status,
            reason: outcome.status === "RTO" ? "Synthetic: not delivered" : undefined,
            occurredAt: outcome.occurredAt,
          },
          fetchFn,
        );
        const p = (summary.byPersona[outcome.persona] ??= { delivered: 0, rto: 0 });
        if (outcome.status === "RTO") {
          summary.rto++;
          p.rto++;
        } else {
          summary.delivered++;
          p.delivered++;
        }
      } catch {
        summary.failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, opts.concurrency) }, worker));
  return summary;
}
