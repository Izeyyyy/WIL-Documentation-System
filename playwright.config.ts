import { defineConfig } from "@playwright/test";

// End-to-end smoke tests against a running app connected to the real Supabase project.
// Not part of CI (they need .env.local and a connected Drive): npm run test:e2e
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  reporter: "list",
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3001", viewport: { width: 1280, height: 900 }, screenshot: "only-on-failure" },
});
