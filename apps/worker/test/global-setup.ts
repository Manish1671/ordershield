import { prepareTestDatabase } from "@ordershield/db/testing";

export default async function setup(): Promise<void> {
  await prepareTestDatabase();
}
