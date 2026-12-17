import { Inject, Injectable, Logger } from "@nestjs/common";
import type { AddressInput, AddressQualityResult, RiskModelInfo } from "@ordershield/shared";
import { APP_CONFIG, type AppConfig } from "../config";

export const API_RISK_CLIENT = Symbol("API_RISK_CLIENT");

export interface AddressQualityClient {
  /** Address quality, or null if the risk service is unavailable (the page then shows no hints). */
  addressQuality(address: AddressInput): Promise<AddressQualityResult | null>;
  /** Which scorer the risk service uses and the trained model's metrics; null if unavailable. */
  modelInfo(): Promise<RiskModelInfo | null>;
}

@Injectable()
export class HttpAddressQualityClient implements AddressQualityClient {
  private readonly logger = new Logger(HttpAddressQualityClient.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async addressQuality(address: AddressInput): Promise<AddressQualityResult | null> {
    try {
      const res = await fetch(new URL("/v1/address-quality", this.config.RISK_SERVICE_URL), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(address),
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as AddressQualityResult;
    } catch (error) {
      this.logger.warn(`Address quality unavailable: ${String(error)}`);
      return null;
    }
  }

  async modelInfo(): Promise<RiskModelInfo | null> {
    try {
      const res = await fetch(new URL("/v1/model", this.config.RISK_SERVICE_URL), {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as RiskModelInfo;
    } catch (error) {
      this.logger.warn(`Model info unavailable: ${String(error)}`);
      return null;
    }
  }
}
