import fs from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.PORT ?? "3000";
const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = externalBaseURL || `http://127.0.0.1:${PORT}`;
const localChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const chromeChannel = !process.env.CI && fs.existsSync(localChrome) ? "chrome" : undefined;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false, // E2E hits a shared local Supabase; keep serial.
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /parity-.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], ...(chromeChannel ? { channel: chromeChannel } : {}) },
    },
    {
      name: "mobile-chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(chromeChannel ? { channel: chromeChannel } : {}),
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  ...(externalBaseURL
    ? {}
    : {
        webServer: {
          command: process.env.PLAYWRIGHT_SERVER_CMD || "npm run dev",
          url: baseURL,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      }),
});
