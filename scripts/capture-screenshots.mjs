#!/usr/bin/env node
/**
 * 擷取 CommerceOps Console 正式環境（Vercel production）的桌機與手機截圖，
 * 輸出至 docs/screenshots/。
 *
 * 使用 apps/admin 已安裝的 @playwright/test（不新增任何依賴）。
 * 擷取前會設定 localStorage 關閉首次造訪的 Demo 導覽，並於拍照前隱藏 CWV 浮動按鈕
 * 容器（避免浮動按鈕在首屏截圖中遮住內容；此隱藏只影響 README 截圖，線上 demo 不受影響）。
 *
 * 用法：
 *   node scripts/capture-screenshots.mjs
 *   ADMIN_URL=http://localhost:3000 STOREFRONT_URL=http://localhost:3001 node scripts/capture-screenshots.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(ROOT_DIR, "docs", "screenshots");

const ADMIN_URL = (process.env.ADMIN_URL ?? "https://commerceops-console.vercel.app").replace(
  /\/+$/,
  "",
);
const STOREFRONT_URL = (
  process.env.STOREFRONT_URL ?? "https://commerceops-storefront.vercel.app"
).replace(/\/+$/, "");

// ponytail: installed-dep: 使用 apps/admin 已安裝的 @playwright/test | upgrade if: 根目錄直接安裝 playwright
const adminRequire = createRequire(path.join(ROOT_DIR, "apps", "admin", "package.json"));
const { chromium } = adminRequire("@playwright/test");

const TARGETS = [
  {
    name: "admin-dashboard",
    url: `${ADMIN_URL}/`,
    async waitReady(page) {
      const main = page.locator("main");
      await main.getByRole("heading", { level: 1, name: "儀表板" }).waitFor({
        state: "visible",
        timeout: 15000,
      });
      await main.getByTestId("kpi-today-orders").waitFor({
        state: "visible",
        timeout: 15000,
      });
    },
  },
  {
    name: "admin-orders",
    url: `${ADMIN_URL}/orders`,
    async waitReady(page) {
      const main = page.locator("main");
      await main.getByRole("heading", { level: 1, name: "訂單管理" }).waitFor({
        state: "visible",
        timeout: 15000,
      });
      await main.getByTestId("order-row").first().waitFor({
        state: "visible",
        timeout: 15000,
      });
    },
  },
  {
    name: "storefront-home",
    url: `${STOREFRONT_URL}/`,
    async waitReady(page) {
      const main = page.locator("main");
      await main
        .getByRole("heading", { level: 1, name: "品牌接單、庫存到出貨，一個平台搞定" })
        .waitFor({
          state: "visible",
          timeout: 15000,
        });
      await main.getByRole("heading", { level: 2, name: "上架商品" }).waitFor({
        state: "visible",
        timeout: 15000,
      });
    },
  },
];

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900, isMobile: false },
  { name: "mobile", width: 390, height: 844, isMobile: true },
];

async function captureAll() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  try {
    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: viewport.isMobile ? 2 : 1,
        isMobile: viewport.isMobile,
        hasTouch: viewport.isMobile,
        locale: "zh-TW",
      });

      await context.addInitScript(() => {
        try {
          window.localStorage.setItem(
            "commerceops:demo-guide",
            JSON.stringify({ version: 1, dismissed: true, done: [] }),
          );
          window.localStorage.setItem("commerceops:web-vitals-open", "0");
        } catch {
          // 忽略 storage 寫入失敗
        }
      });

      const page = await context.newPage();

      for (const target of TARGETS) {
        const outFile = path.join(OUTPUT_DIR, `${target.name}-${viewport.name}.png`);
        console.log(`Capturing ${target.url} (${viewport.width}x${viewport.height}) -> ${outFile}`);

        await page.goto(target.url, { waitUntil: "networkidle", timeout: 30000 });
        await target.waitReady(page);
        // 等待 lazy-load 圖表與版面穩定
        await page.waitForTimeout(800);
        // 隱藏 CWV 浮動按鈕容器，避免在首屏截圖遮住內容（只影響 README 截圖，線上 demo 不受影響）
        await page.addStyleTag({
          content:
            'div:has(> [data-testid="web-vitals-toggle"]), [data-testid="web-vitals-toggle"] { display: none !important; }',
        });

        await page.screenshot({ path: outFile, fullPage: false });
      }

      await context.close();
    }
  } finally {
    await browser.close();
  }

  console.log("All screenshots captured successfully.");
}

captureAll().catch((err) => {
  console.error("Failed to capture screenshots:", err);
  process.exit(1);
});
