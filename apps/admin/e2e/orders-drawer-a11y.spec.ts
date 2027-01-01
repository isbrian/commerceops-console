import { expect, test } from "@playwright/test";

/**
 * 訂單列表 grid 語意與訂單詳情抽屜鍵盤／焦點管理 E2E：
 * - grid / row / gridcell / columnheader 與 aria-rowcount（資料筆數 + 表頭列）
 * - Space 開抽屜且不捲動頁面
 * - Tab / Shift+Tab 焦點留在原生 <dialog> 內
 * - Esc 關閉後焦點回到觸發該抽屜的訂單列
 */
test("訂單抽屜：Space 開啟不捲動、Tab/Shift+Tab 焦點鎖定、Esc 關閉還原焦點", async ({ page }) => {
  await page.goto("/orders");
  const grid = page.getByRole("grid", { name: "訂單列表" });
  await expect(grid).toBeVisible();
  await expect(grid).toHaveAttribute("aria-rowcount", "10001");

  const firstRow = page.getByTestId("order-row").first();
  await expect(firstRow).toHaveAttribute("role", "row");
  await expect(firstRow).toHaveAttribute("aria-rowindex", "2");

  // 焦點停在第一列，按 Space 開抽屜且不捲動視窗
  await firstRow.focus();
  await expect(firstRow).toBeFocused();
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await page.keyboard.press("Space");

  const dialog = page.getByRole("dialog", { name: /訂單 .* 詳情/ });
  await expect(dialog).toBeVisible();
  const scrollAfter = await page.evaluate(() => window.scrollY);
  expect(scrollAfter).toBe(scrollBefore);

  // 原生 <dialog>.showModal() 使背景 inert：Tab／Shift+Tab 越過邊界不會掉到背景互動元素
  const focusableCount = await dialog
    .locator(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
    .count();
  expect(focusableCount).toBeGreaterThan(0);
  const steps = focusableCount + 2;

  let sawInsideDialog = await dialog.evaluate((el) => el.contains(document.activeElement));

  for (let i = 0; i < steps; i++) {
    await page.keyboard.press("Tab");
    const state = await dialog.evaluate((el) => ({
      inDialog: el.contains(document.activeElement),
      isBody: document.activeElement === document.body,
    }));
    if (state.inDialog) sawInsideDialog = true;
    expect(state.inDialog || state.isBody).toBe(true);
  }

  for (let i = 0; i < steps; i++) {
    await page.keyboard.press("Shift+Tab");
    const state = await dialog.evaluate((el) => ({
      inDialog: el.contains(document.activeElement),
      isBody: document.activeElement === document.body,
    }));
    if (state.inDialog) sawInsideDialog = true;
    expect(state.inDialog || state.isBody).toBe(true);
  }

  expect(sawInsideDialog).toBe(true);

  // 直接驗證背景元素為 inert：嘗試程式聚焦對話框外的狀態篩選，焦點不得移到該元素
  const bgElement = page.getByTestId("status-filter");
  const focusedBg = await bgElement.evaluate((el) => {
    (el as HTMLElement).focus();
    return document.activeElement === el;
  });
  expect(focusedBg).toBe(false);

  // Esc 關閉後焦點回到觸發列
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(firstRow).toBeFocused();
});

test("訂單抽屜：點擊 ✕ 按鈕關閉後焦點回到觸發列", async ({ page }) => {
  await page.goto("/orders");
  const firstRow = page.getByTestId("order-row").first();
  await expect(firstRow).toBeVisible();

  await firstRow.click();
  const dialog = page.getByRole("dialog", { name: /訂單 .* 詳情/ });
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "關閉", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(firstRow).toBeFocused();
});

test("訂單抽屜：點擊背景關閉後焦點回到觸發列", async ({ page }) => {
  await page.goto("/orders");
  const firstRow = page.getByTestId("order-row").first();
  await expect(firstRow).toBeVisible();

  await firstRow.click();
  const dialog = page.getByRole("dialog", { name: /訂單 .* 詳情/ });
  await expect(dialog).toBeVisible();

  // (5, 300) 落在右側抽屜之外的 ::backdrop 區域
  await page.mouse.click(5, 300);
  await expect(dialog).toBeHidden();
  await expect(firstRow).toBeFocused();
});

test("手機版 390×844 主選單抽屜：點擊背景關閉後焦點回到漢堡按鈕", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const hamburger = page.getByTestId("mobile-nav-toggle");
  await expect(hamburger).toBeVisible();
  await hamburger.click();

  const navDialog = page.locator("#mobile-nav-dialog");
  await expect(navDialog).toBeVisible();

  // (360, 400) 落在左側 w-72（288px）抽屜之外的 ::backdrop 區域
  await page.mouse.click(360, 400);
  await expect(navDialog).toBeHidden();
  await expect(hamburger).toBeFocused();
});
