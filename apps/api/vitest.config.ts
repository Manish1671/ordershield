import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";
import { testDatabaseUrl } from "./test/support/test-db";

/**
 * Integration tests run against a real Postgres (the tenant-isolation guarantees are only worth
 * something if they are proven against the database). They use a separate `<db>_test` database,
 * created and migrated by test/support/global-setup.ts. Start Postgres first: `pnpm infra:up`.
 */

// SWC (instead of esbuild) so Nest's decorator metadata is emitted in tests.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    globalSetup: ["test/support/global-setup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl(),
      JWT_ACCESS_SECRET: "test-only-jwt-secret-0123456789abcdef",
      QUEUE_PREFIX: "ordershield-test",
      // Suites sign up many brands from one IP; the limiter itself is tested with its own limits.
      RATE_LIMIT_AUTH_PER_MINUTE: "0",
      RATE_LIMIT_PUBLIC_PER_MINUTE: "0",
      RATE_LIMIT_WEBHOOK_PER_MINUTE: "0",
    },
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
  plugins: [swc.vite({ module: { type: "es6" } })],
});
