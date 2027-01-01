import { expect, test } from "@playwright/test";

/**
 * WMS 揀貨台純鍵盤操作 E2E：
 * - ↑↓ 移動 active 品項
 * - Enter / Space 確認品項並自動前進
 * - 全部品項處理完後 ship-order 啟用
 */
test("揀貨台鍵盤流程：↑↓ 移動、Enter／Space 確認後出貨鈕啟用", async ({ page }) => {
  await page.goto("/picking");
  await expect(page.getByTestId("picking-task").first()).toBeVisible();

  const listbox = page.getByTestId("picking-items");
  const options = listbox.getByRole("option");
  const itemCount = await options.count();
  expect(itemCount).toBeGreaterThan(0);

  const shipButton = page.getByTestId("ship-order");
  await expect(shipButton).toBeDisabled();

  await listbox.focus();
  await expect(options.first()).toHaveAttribute("aria-selected", "true");

  // 若超過 1 個品項，驗證 ↓ 與 ↑ 移動 active 狀態
  if (itemCount > 1) {
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowUp");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
  }

  // 交替使用 Enter 與 Space 確認所有品項
  for (let i = 0; i < itemCount; i++) {
    await page.keyboard.press(i % 2 === 0 ? "Enter" : "Space");
  }

  for (let i = 0; i < itemCount; i++) {
    await expect(options.nth(i)).toContainText("已確認");
  }
  await expect(shipButton).toBeEnabled();
});
