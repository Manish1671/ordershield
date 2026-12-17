import type { VerificationChannel } from "@ordershield/shared";
import nodemailer from "nodemailer";
import type { WorkerConfig } from "../config";

export interface OutgoingMessage {
  channel: VerificationChannel;
  /** E.164 phone or email address. */
  to: string;
  subject?: string;
  body: string;
}

export interface MessageProvider {
  readonly name: string;
  send(message: OutgoingMessage): Promise<{ providerMessageId: string | null }>;
}

/** Development provider: nothing leaves the machine; the Message row is the outbox. */
export class LogProvider implements MessageProvider {
  readonly name = "log";

  async send(): Promise<{ providerMessageId: null }> {
    return { providerMessageId: null };
  }
}

export class SmtpProvider implements MessageProvider {
  readonly name = "smtp";
  private readonly transport;

  constructor(
    smtpUrl: string,
    private readonly from: string,
  ) {
    this.transport = nodemailer.createTransport(smtpUrl);
  }

  async send(m: OutgoingMessage): Promise<{ providerMessageId: string | null }> {
    const info = await this.transport.sendMail({
      from: this.from,
      to: m.to,
      subject: m.subject ?? "Your order",
      text: m.body,
    });
    return { providerMessageId: info.messageId ?? null };
  }
}

/** SMS and WhatsApp through Twilio's Messages API (needs an account; WhatsApp needs a sender). */
export class TwilioProvider implements MessageProvider {
  readonly name = "twilio";

  constructor(
    private readonly accountSid: string,
    private readonly authToken: string,
    private readonly from: string,
    private readonly whatsapp: boolean,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(m: OutgoingMessage): Promise<{ providerMessageId: string | null }> {
    const prefix = this.whatsapp ? "whatsapp:" : "";
    const res = await this.fetchFn(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(this.accountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          authorization: `Basic ${Buffer.from(`${this.accountSid}:${this.authToken}`).toString("base64")}`,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          To: `${prefix}${m.to}`,
          From: `${prefix}${this.from}`,
          Body: m.body,
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) throw new Error(`Twilio HTTP ${res.status}: ${data.message ?? "unknown error"}`);
    return { providerMessageId: data.sid ?? null };
  }
}

export type ProviderRegistry = Record<VerificationChannel, MessageProvider>;

export function buildProviders(config: WorkerConfig): ProviderRegistry {
  const log = new LogProvider();
  const twilio = (from: string | undefined, whatsapp: boolean) =>
    new TwilioProvider(
      config.TWILIO_ACCOUNT_SID as string,
      config.TWILIO_AUTH_TOKEN as string,
      from ?? "",
      whatsapp,
    );
  return {
    EMAIL:
      config.MESSAGE_PROVIDER_EMAIL === "smtp"
        ? new SmtpProvider(config.SMTP_URL, config.EMAIL_FROM)
        : log,
    SMS: config.MESSAGE_PROVIDER_SMS === "twilio" ? twilio(config.TWILIO_FROM_SMS, false) : log,
    WHATSAPP:
      config.MESSAGE_PROVIDER_WHATSAPP === "twilio"
        ? twilio(config.TWILIO_FROM_WHATSAPP, true)
        : log,
  };
}

export const MESSAGE_PROVIDERS = Symbol("MESSAGE_PROVIDERS");
