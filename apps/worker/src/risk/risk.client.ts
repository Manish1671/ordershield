import { Inject, Injectable } from "@nestjs/common";
import {
  type RiskScoreRequest,
  type RiskScoreResponse,
  RiskScoreResponseSchema,
} from "@ordershield/shared";
import { WORKER_CONFIG, type WorkerConfig } from "../config";

export const RISK_CLIENT = Symbol("RISK_CLIENT");

export interface RiskClient {
  score(request: RiskScoreRequest): Promise<RiskScoreResponse>;
}

/** Calls the Python risk service. Failures throw, so BullMQ retries the job with backoff. */
@Injectable()
export class HttpRiskClient implements RiskClient {
  constructor(@Inject(WORKER_CONFIG) private readonly config: WorkerConfig) {}

  async score(request: RiskScoreRequest): Promise<RiskScoreResponse> {
    const res = await fetch(new URL("/v1/score", this.config.RISK_SERVICE_URL), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Risk service returned HTTP ${res.status}: ${await res.text()}`);
    return RiskScoreResponseSchema.parse(await res.json());
  }
}
