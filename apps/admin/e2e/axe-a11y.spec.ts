import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const STOREFRONT_PORT = process.env.PLAYWRIGHT_STOREFRONT_PORT ?? "3201";
const STOREFRONT_URL = `http://localhost:${STOREFRONT_PORT}`;

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function assertNoSeriousOrCritical(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();

  const counts = {
    critical: 0,
    serious: 0,
    moderate: 0,
    minor: 0,
  };
  for (const v of results.violations) {
    if (v.impact === "critical") counts.critical++;
    else if (v.impact === "serious") counts.serious++;
    else if (v.impact === "moderate") counts.moderate++;
    else if (v.impact === "minor") counts.minor++;
  }

  console.log(
    `[axe] ${label}: critical=${counts.critical} serious=${counts.serious} moderate=${counts.moderate} minor=${counts.minor}`,
  );

  const blocking = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  if (blocking.length > 0) {
    console.error(`[axe] Blocking violations on ${label}:`, JSON.stringify(blocking, null, 2));
  }
  expect(blocking, `${label} 不得有 serious / critical axe 違規`).toEqual([]);
}

test.describe("axe-core WCAG 2.1 AA 無障礙掃描", () => {
  test("admin /（儀表板）", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");
    await assertNoSeriousOrCritical(page, "admin /");
  });

  test("admin /orders（訂單管理）", async ({ page }) => {
    await page.goto("/orders");
    await expect(page.getByTestId("order-row").first()).toBeVisible();
    await assertNoSeriousOrCritical(page, "admin /orders");
  });

  test("admin /orders（訂單詳情抽屜開啟）", async ({ page }) => {
    await page.goto("/orders");
    await expect(page.getByTestId("order-row").first()).toBeVisible();
    await page.getByTestId("order-row").first().click();
    await expect(page.getByRole("dialog", { name: /訂單 .* 詳情/ })).toBeVisible();
    await assertNoSeriousOrCritical(page, "admin /orders (drawer open)");
  });

  test("admin /picking（WMS 揀貨台）", async ({ page }) => {
    await page.goto("/picking");
    await expect(page.getByTestId("picking-task").first()).toBeVisible();
    await assertNoSeriousOrCritical(page, "admin /picking");
  });

  test("admin /products（商品管理）", async ({ page }) => {
    await page.goto("/products");
    await expect(page.getByTestId("product-row").first()).toBeVisible();
    await assertNoSeriousOrCritical(page, "admin /products");
  });

  test("admin /products/prod-tee（商品編輯）", async ({ page }) => {
    await page.goto("/products/prod-tee");
    await expect(page.getByTestId("sku-row").first()).toBeVisible();
    await assertNoSeriousOrCritical(page, "admin /products/prod-tee");
  });

  test("admin /products/new（新增商品）", async ({ page }) => {
    await page.goto("/products/new");
    await expect(page.getByTestId("sku-row").first()).toBeVisible();
    await assertNoSeriousOrCritical(page, "admin /products/new");
  });

  test("admin /design-system（Design System 展示頁）", async ({ page }) => {
    await page.goto("/design-system");
    await expect(page.getByTestId("ds-colors")).toBeVisible();
    await assertNoSeriousOrCritical(page, "admin /design-system");
  });

  test("admin 手機版 390×844 主選單抽屜開啟", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByTestId("mobile-nav-toggle")).toBeVisible();
    await page.getByTestId("mobile-nav-toggle").click();
    await expect(page.locator("#mobile-nav-dialog")).toBeVisible();
    await assertNoSeriousOrCritical(page, "admin mobile 390x844 (nav drawer open)");
  });

  test("storefront /（商店首頁）", async ({ page }) => {
    await page.goto(`${STOREFRONT_URL}/`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await assertNoSeriousOrCritical(page, "storefront /");
  });

  test("storefront /products/prod-tee（商品詳情頁）", async ({ page }) => {
    await page.goto(`${STOREFRONT_URL}/products/prod-tee`);
    await expect(page.getByRole("heading", { name: "有機棉素色 T 恤" })).toBeVisible();
    await assertNoSeriousOrCritical(page, "storefront /products/prod-tee");
  });

  test("admin /（Web Vitals 面板展開）", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");
    await page.getByTestId("web-vitals-toggle").click();
    await expect(page.getByTestId("web-vitals-panel")).toBeVisible();
    await assertNoSeriousOrCritical(page, "admin / (web-vitals panel open)");
  });

  test("storefront /（Web Vitals 面板展開）", async ({ page }) => {
    await page.goto(`${STOREFRONT_URL}/`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.getByTestId("web-vitals-toggle").click();
    await expect(page.getByTestId("web-vitals-panel")).toBeVisible();
    await assertNoSeriousOrCritical(page, "storefront / (web-vitals panel open)");
  });

  test("admin /（Demo 導覽開啟）", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");
    await page.getByTestId("demo-guide-toggle").click();
    await expect(page.getByTestId("demo-guide-panel")).toBeVisible();
    await assertNoSeriousOrCritical(page, "admin / (demo guide open)");
  });
});
