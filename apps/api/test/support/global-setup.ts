import { prepareTestDatabase } from "@ordershield/db/testing";

/** Creates the test database if needed and applies all migrations to it. */
export default async function setup(): Promise<void> {
  await prepareTestDatabase();
}
