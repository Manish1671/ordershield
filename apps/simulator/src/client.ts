import type { OrderIngestResult } from "@ordershield/shared";
import { SIGNATURE_HEADER, STORE_HEADER, signWebhook } from "@ordershield/shared/node";

export interface SimConfig {
  apiUrl: string;
  apiKey: string;
  storeId: string;
  webhookSecret: string;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`HTTP ${status}: ${body.slice(0, 300)}`);
  }
}

/** Posts a JSON body to a store webhook endpoint with API key + HMAC signature. */
export async function postSigned<T = OrderIngestResult>(
  config: SimConfig,
  path: string,
  body: unknown,
  fetchFn: typeof fetch = fetch,
): Promise<T> {
  const raw = JSON.stringify(body);
  const res = await fetchFn(new URL(path, config.apiUrl), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": config.apiKey,
      [STORE_HEADER]: config.storeId,
      [SIGNATURE_HEADER]: signWebhook(config.webhookSecret, raw),
    },
    body: raw,
  });
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, text);
  return JSON.parse(text) as T;
}

/** A minimal cookie-carrying session against the dashboard API (for `setup`). */
export class DashboardSession {
  private cookies = new Map<string, string>();

  constructor(
    private readonly apiUrl: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.fetchFn(new URL(path, this.apiUrl), {
      method,
      headers: {
        "content-type": "application/json",
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    for (const header of res.headers.getSetCookie()) {
      const pair = header.split(";", 1)[0] ?? "";
      const i = pair.indexOf("=");
      if (i > 0) this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    if (!res.ok) throw new HttpError(res.status, text);
    return (text ? JSON.parse(text) : undefined) as T;
  }
}
