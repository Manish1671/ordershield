import type { OrderWebhookPayload } from "@ordershield/shared";
import {
  CITIES,
  FIRST_NAMES,
  GOOD_LANDMARKS,
  JUNK_NAMES,
  LAST_NAMES,
  LOCALITIES,
  PRODUCTS,
  SOCIETIES,
  VAGUE_LANDMARKS,
  type City,
} from "./data";
import { hash32, Rng } from "./random";

/**
 * Hidden buyer behaviour behind a synthetic order. The platform never sees it; the simulator
 * uses it later to decide synthetic outcomes (delivered / RTO) and customer replies.
 */
export type Persona = "genuine" | "impulsive" | "prankster" | "serial_refuser";

export type AddressQuality = "good" | "medium" | "poor";

export interface SyntheticOrder {
  index: number;
  persona: Persona;
  addressQuality: AddressQuality;
  city: City;
  payload: OrderWebhookPayload;
}

export interface GeneratorOptions {
  seed: number;
  /** Share of orders paid cash on delivery (0-1). */
  codShare: number;
  /** Placement time of the run's first order (index `firstIndex`). */
  startAt: Date;
  /** Index of the run's first order (orders are spaced from it). Default 0. */
  firstIndex?: number;
  /** Time between consecutive orders. Default 165 s. Orders never get a future timestamp. */
  spacingMs?: number;
}

const PERSONAS: readonly (readonly [Persona, number])[] = [
  ["genuine", 70],
  ["impulsive", 20],
  ["prankster", 5],
  ["serial_refuser", 5],
];

/** Size of the pool of returning customers per seed (repeat buyers share these phones). */
const RETURNING_POOL = 60;

/** The externalId encodes seed and index, so any order can be regenerated from its id. */
export function externalIdFor(seed: number, index: number): string {
  return `SIM-${seed}-${index}`;
}

export function parseExternalId(externalId: string): { seed: number; index: number } | null {
  const m = /^SIM-(\d+)-(\d+)$/.exec(externalId);
  return m ? { seed: Number(m[1]), index: Number(m[2]) } : null;
}

function phoneFor(rng: Rng, persona: Persona): string {
  if (persona === "prankster" && rng.chance(0.4)) {
    const d = rng.pick(["9", "8", "7"]);
    return d.repeat(10); // obviously fake, e.g. 9999999999
  }
  const first = rng.pick(["6", "7", "8", "9"]);
  let rest = "";
  for (let i = 0; i < 9; i++) rest += String(rng.int(0, 9));
  const national = first + rest;
  // Stores send phones in many shapes; normalization must cope.
  return rng.weighted([
    [`+91${national}`, 4],
    [`+91 ${national.slice(0, 5)} ${national.slice(5)}`, 2],
    [`0${national}`, 1],
    [national, 3],
  ] as const);
}

function returningPhone(seed: number, slot: number): string {
  const rng = new Rng(hash32(`returning-${seed}-${slot}`));
  return phoneFor(rng, "genuine");
}

function addressFor(rng: Rng, quality: AddressQuality, city: City) {
  const pincode = String(rng.int(city.pinFrom, city.pinTo));
  if (quality === "good") {
    return {
      line1: `Flat ${rng.int(1, 12)}0${rng.int(1, 9)}, ${rng.pick(SOCIETIES)}`,
      line2: `${rng.pick(LOCALITIES)}, ${city.city}`,
      landmark: rng.chance(0.5) ? rng.pick(GOOD_LANDMARKS) : undefined,
      city: city.city,
      state: city.state,
      pincode,
    };
  }
  if (quality === "medium") {
    return {
      line1: `H.No ${rng.int(1, 400)}, ${rng.pick(["gali no", "lane", "street"])} ${rng.int(1, 12)}`,
      line2: rng.chance(0.5) ? rng.pick(LOCALITIES) : undefined,
      landmark: rng.pick(VAGUE_LANDMARKS),
      city: city.city,
      state: city.state,
      pincode,
    };
  }
  return {
    line1: rng.pick([...VAGUE_LANDMARKS, "ghar", "shop", "same as before", "call me"]),
    line2: undefined,
    landmark: rng.chance(0.5) ? rng.pick(VAGUE_LANDMARKS) : undefined,
    city: city.city,
    state: city.state,
    pincode,
  };
}

/** Deterministically generates order `index` of a run with the given seed. */
export function generateOrder(index: number, opts: GeneratorOptions): SyntheticOrder {
  const rng = new Rng(hash32(`order-${opts.seed}-${index}`));
  const persona = rng.weighted(PERSONAS);
  const city = rng.weighted(CITIES.map((c) => [c, c.weight] as const));

  const addressQuality: AddressQuality = rng.weighted(
    persona === "genuine"
      ? ([
          ["good", 75],
          ["medium", 22],
          ["poor", 3],
        ] as const)
      : persona === "impulsive"
        ? ([
            ["good", 30],
            ["medium", 50],
            ["poor", 20],
          ] as const)
        : ([
            ["good", 10],
            ["medium", 30],
            ["poor", 60],
          ] as const),
  );

  const isReturning =
    persona === "serial_refuser" ? true : persona === "genuine" ? rng.chance(0.25) : false;
  const phone = isReturning
    ? returningPhone(
        opts.seed,
        persona === "serial_refuser" ? rng.int(0, 7) : rng.int(8, RETURNING_POOL),
      )
    : phoneFor(rng, persona);

  const first = rng.pick(FIRST_NAMES);
  const last = rng.pick(LAST_NAMES);
  const name =
    persona === "prankster" && rng.chance(0.6) ? rng.pick(JUNK_NAMES) : `${first} ${last}`;
  const email =
    persona === "genuine" && rng.chance(0.7)
      ? `${first}.${last}${rng.int(1, 99)}@example.test`.toLowerCase()
      : undefined;

  const itemCount =
    persona === "serial_refuser"
      ? rng.int(2, 4)
      : rng.weighted([
          [1, 70],
          [2, 22],
          [3, 8],
        ] as const);
  const items = Array.from({ length: itemCount }, () => {
    const p = rng.pick(PRODUCTS);
    const rupees = Math.round(rng.int(p.min, p.max) / 10) * 10 - 1;
    return {
      sku: `${p.sku}-${rng.pick(["S", "M", "L", "XL", "STD"])}`,
      name: `${p.name} (synthetic)`,
      quantity: rng.weighted([
        [1, 85],
        [2, 12],
        [3, 3],
      ] as const),
      unitPricePaise: rupees * 100,
    };
  });
  const itemsTotal = items.reduce((s, i) => s + i.quantity * i.unitPricePaise, 0);
  const shipping = itemsTotal < 49_900 ? 4_900 : 0;

  const codShare = persona === "genuine" ? opts.codShare : Math.min(1, opts.codShare + 0.25);
  const paymentMethod = rng.chance(codShare) ? "COD" : "PREPAID";

  const spacing = opts.spacingMs ?? 165_000;
  const offset = (index - (opts.firstIndex ?? 0)) * spacing + rng.int(0, Math.min(spacing, 60_000));
  const placedAt = new Date(Math.min(Date.now(), opts.startAt.getTime() + offset));

  return {
    index,
    persona,
    addressQuality,
    city,
    payload: {
      externalId: externalIdFor(opts.seed, index),
      orderNumber: `#SIM${opts.seed % 1000}-${1000 + index}`,
      placedAt: placedAt.toISOString(),
      paymentMethod,
      currency: "INR",
      amountPaise: itemsTotal + shipping,
      customer: { phone, name, ...(email ? { email } : {}) },
      shippingAddress: { name, ...addressFor(rng, addressQuality, city) },
      items,
    },
  };
}
