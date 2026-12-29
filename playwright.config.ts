import { defineConfig, devices } from "@playwright/test";

/** Runs against an app that is already up. compose.test.yaml starts one with a throwaway database. */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: true,
  reporter: "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:8080",
    locale: "es-CL",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"], testIgnore: "phone.spec.ts" },
    { name: "phone", use: devices["Pixel 7"], testMatch: "phone.spec.ts" },
  ],
});
