import { Prisma } from "@ordershield/db";

/**
 * For a unique-constraint violation (P2002), a string naming the violated constraint and fields
 * (e.g. "orders_storeId_externalId_key"); otherwise undefined.
 *
 * With a driver adapter, Prisma puts the constraint under meta.driverAdapterError.cause rather
 * than meta.target, and that error object does not survive JSON.stringify, so both are read.
 */
export function uniqueViolationTarget(error: unknown): string | undefined {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return undefined;
  }
  const meta = (error.meta ?? {}) as {
    target?: unknown;
    driverAdapterError?: { cause?: { constraint?: { index?: string; fields?: string[] } } };
  };
  const constraint = meta.driverAdapterError?.cause?.constraint;
  return [
    JSON.stringify(meta.target ?? null),
    constraint?.index ?? "",
    ...(constraint?.fields ?? []),
  ].join(" ");
}
