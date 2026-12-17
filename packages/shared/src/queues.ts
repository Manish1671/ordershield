/** Central list of BullMQ queue names so producers (api) and consumers (worker) agree. */
export const QUEUES = {
  system: "system",
  /** Score an order, then evaluate the brand's rules. */
  orders: "orders",
  /** Send customer messages (verification, reminders, prepaid offers). */
  messages: "messages",
} as const;
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export const JOBS = {
  scoreOrder: "score-order",
  sendVerification: "send-verification",
  sendReminder: "send-reminder",
  expireVerification: "expire-verification",
} as const;

export interface ScoreOrderJob {
  brandId: string;
  orderId: string;
  /** Why scoring was requested, e.g. "order.received" or "address.updated". */
  trigger: string;
}

export interface VerificationJob {
  brandId: string;
  verificationId: string;
}
