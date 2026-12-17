import { testDatabaseUrl } from "@ordershield/db/testing";
import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

/**
 * Unit tests plus integration tests (test/) that run the order pipeline against a real Postgres
 * (`<db>_test`, shared with the api tests) and Redis under a test-only queue prefix, so a running
 * dev worker never sees these jobs. Start both first: `pnpm infra:up`.
 */
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl(),
      QUEUE_PREFIX: "ordershield-test-worker",
    },
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
  // SWC (instead of esbuild) so Nest's decorator metadata is emitted in tests.
  plugins: [swc.vite({ module: { type: "es6" } })],
});
