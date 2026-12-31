import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 20_000,
    // Les tests en base utilisent un Postgres local (pnpm db:test:up), jamais DATABASE_URL.
    globalSetup: "./tests/base-locale/preparer-base.ts",
    setupFiles: "./tests/base-locale/setup.ts",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
