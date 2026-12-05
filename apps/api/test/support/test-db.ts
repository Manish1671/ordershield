/** URL of the integration-test database: TEST_DATABASE_URL, or DATABASE_URL with `_test` appended to its name. */
export function testDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.TEST_DATABASE_URL) return env.TEST_DATABASE_URL;
  const url = new URL(
    env.DATABASE_URL ?? "postgresql://ordershield:ordershield@localhost:5432/ordershield",
  );
  url.pathname = `${url.pathname}_test`;
  return url.toString();
}
