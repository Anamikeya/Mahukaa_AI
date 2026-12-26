import path from "node:path";
import { defineConfig } from "vitest/config";

const at = (p: string) => path.resolve(import.meta.dirname, p);
export default defineConfig({
  resolve: { alias: { "@": at("src"), "server-only": at("tests/empty.ts") } },
  test: { include: ["tests/**/*.test.ts"], testTimeout: 40_000, hookTimeout: 40_000, env: { SITE_URL: "http://localhost:3201", AUTH_SECRET: "test-secret-that-is-at-least-32-chars" } },
});
