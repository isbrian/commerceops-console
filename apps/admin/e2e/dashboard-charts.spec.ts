import { expect, test } from "@playwright/test";

test.describe("儀表板資料視覺化（趨勢圖與通路圖）", () => {
  test("Tab 進入趨勢圖並按 → 兩次顯示對應日期與營收，兩張通路圖各有 4 條且兩個資料表存在", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");

    const salesChart = page.getByTestId("sales-chart-interactive");
    await expect(salesChart).toBeVisible();

    // 以 Tab 鍵實際導覽進入趨勢圖
    let focused = false;
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      if (await salesChart.evaluate((el) => el === document.activeElement)) {
        focused = true;
        break;
      }
    }
    expect(focused, "應可透過 Tab 鍵進入趨勢圖").toBe(true);

    const tooltip = page.getByTestId("sales-chart-tooltip");
    await expect(tooltip).toBeVisible();
    const initialText = await tooltip.innerText();

    // 按 → 兩次，tooltip 切換至對應日期並顯示筆數與營收
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(tooltip).toBeVisible();
    const movedText = await tooltip.innerText();
    expect(movedText).not.toBe(initialText);
    expect(movedText).toMatch(/\d{1,2}\/\d{1,2}/);
    expect(movedText).toMatch(/NT\$\s?[\d,]+/);

    // Esc 關閉 tooltip
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();

    // 兩張通路圖（small multiples）都存在且各有 4 條
    const revenueChart = page.getByTestId("channel-revenue-chart");
    const ordersChart = page.getByTestId("channel-orders-chart");
    await expect(revenueChart).toBeVisible();
    await expect(ordersChart).toBeVisible();
    await expect(page.getByTestId("channel-revenue-bar")).toHaveCount(4);
    await expect(page.getByTestId("channel-orders-bar")).toHaveCount(4);

    // 兩個無障礙資料表皆存在
    const tables = page.getByRole("table");
    await expect(tables).toHaveCount(2);
    await expect(page.getByRole("table", { name: "近 14 天銷售趨勢資料表" })).toBeAttached();
    await expect(page.getByRole("table", { name: "各通路營收與訂單數資料表" })).toBeAttached();
  });

  test("390px 手機版圖表完整顯示且沒有整頁水平捲動", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");
    await expect(page.getByRole("img", { name: "近 14 天銷售趨勢圖" })).toBeVisible();
    await expect(page.getByRole("img", { name: "通路營收長條圖" })).toBeVisible();
    await expect(page.getByRole("img", { name: "通路訂單數長條圖" })).toBeVisible();

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });
});
