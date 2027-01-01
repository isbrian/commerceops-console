import { expect, test } from "@playwright/test";

const PAGES = [
  { slug: "dashboard", path: "/", heading: "儀表板", readyTestId: "kpi-today-orders" },
  { slug: "orders", path: "/orders", heading: "訂單管理", readyTestId: "order-row" },
  { slug: "picking", path: "/picking", heading: "WMS 揀貨台", readyTestId: "picking-task" },
  { slug: "products", path: "/products", heading: "商品管理", readyTestId: "product-row" },
  {
    slug: "product-edit",
    path: "/products/prod-tee",
    heading: "編輯商品",
    readyTestId: "sku-row",
  },
  {
    slug: "design-system",
    path: "/design-system",
    heading: "Design System 展示頁",
    readyTestId: "ds-colors",
  },
] as const;

test.describe("響應式版面檢核與截圖（390×844 / 1440×900）", () => {
  for (const target of PAGES) {
    test(`${target.slug}（${target.path}）無水平溢位並產出雙尺寸截圖`, async ({
      page,
    }, testInfo) => {
      // 390×844 手機版
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(target.path);
      await expect(page.getByRole("heading", { name: target.heading })).toBeVisible();
      await expect(page.getByTestId(target.readyTestId).first()).toBeVisible();

      const mobileOverflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);

      if (target.slug === "dashboard") {
        await expect(page.getByRole("img", { name: "近 14 天銷售趨勢圖" })).toBeVisible();
        for (const id of ["kpi-today-orders", "kpi-pending", "kpi-low-stock", "kpi-revenue"]) {
          const el = page.getByTestId(id);
          await expect(el).toBeVisible();
          const metrics = await el.evaluate((node) => {
            const rect = node.getBoundingClientRect();
            return {
              scrollWidth: node.scrollWidth,
              clientWidth: node.clientWidth,
              right: rect.right,
              innerWidth: window.innerWidth,
            };
          });
          expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
          expect(metrics.right).toBeLessThanOrEqual(metrics.innerWidth);
        }
      }

      await page.screenshot({
        path: testInfo.outputPath(`${target.slug}-390x844.png`),
        fullPage: true,
      });

      // 1440×900 桌機版
      await page.setViewportSize({ width: 1440, height: 900 });
      await expect(page.getByTestId(target.readyTestId).first()).toBeVisible();
      const desktopOverflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(desktopOverflow.scrollWidth).toBeLessThanOrEqual(desktopOverflow.innerWidth);

      await page.screenshot({
        path: testInfo.outputPath(`${target.slug}-1440x900.png`),
        fullPage: true,
      });
    });
  }

  test("訂單虛擬列表在斷點切換後重新量測且不重疊", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/orders");
    await expect(page.getByTestId("order-row").first()).toBeVisible();

    const checkNoOverlap = async (expectedHeight: number) => {
      await expect
        .poll(async () => {
          const boxes = await page.getByTestId("order-row").evaluateAll((nodes) =>
            nodes
              .slice(0, 5)
              .map((n) => {
                const r = n.getBoundingClientRect();
                return { top: Math.round(r.top), height: Math.round(r.height) };
              })
              .sort((a, b) => a.top - b.top),
          );
          if (boxes.length < 2) return false;
          for (let i = 0; i < boxes.length; i++) {
            if (Math.abs(boxes[i]!.height - expectedHeight) > 2) return false;
            if (i > 0 && boxes[i]!.top < boxes[i - 1]!.top + boxes[i - 1]!.height - 1) return false;
          }
          return true;
        })
        .toBe(true);
    };

    await checkNoOverlap(84);
    await page.setViewportSize({ width: 1440, height: 900 });
    await checkNoOverlap(52);
    await page.setViewportSize({ width: 390, height: 844 });
    await checkNoOverlap(84);
  });
});
