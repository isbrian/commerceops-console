import { defineConfig, devices } from "@playwright/test";

// 預設使用 3200 / 3201（避開本機 dev server 的 3000/3001 與 measure-first-load-js.mjs 的 3100/3101），仍可用環境變數覆寫
const PORT = process.env.PLAYWRIGHT_PORT ?? "3200";
const STOREFRONT_PORT = process.env.PLAYWRIGHT_STOREFRONT_PORT ?? "3201";
const BASE_URL = `http://localhost:${PORT}`;
const STOREFRONT_URL = `http://localhost:${STOREFRONT_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    storageState: {
      cookies: [],
      origins: [
        {
          origin: BASE_URL,
          localStorage: [
            {
              name: "commerceops:demo-guide",
              value: JSON.stringify({ version: 1, dismissed: true, done: [] }),
            },
          ],
        },
      ],
    },
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /mobile-smoke\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-iphone13",
      testMatch: /mobile-smoke\.spec\.ts/,
      use: {
        ...devices["iPhone 13"],
        browserName: "chromium",
      },
    },
  ],
  webServer: [
    {
      command: `pnpm exec next start -p ${PORT}`,
      url: BASE_URL,
      // 2026-12-30 本機 port 3000 被另一個專案的 dev server 占用，沿用時不會有任何提示，結果測到別的 app；
      // 改成 false 之後，port 被占用時會直接報錯，確保一律測到本次建置的 production server。
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `pnpm --dir ../storefront exec next start -p ${STOREFRONT_PORT}`,
      url: STOREFRONT_URL,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
