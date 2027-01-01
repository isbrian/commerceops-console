import { expect, test } from "@playwright/test";

/**
 * 主流程 E2E：即時接單 → 訂單篩選 → RBAC 路由守衛 → WMS 揀貨 → 出貨。
 * 資料全為合成 mock，測試不依賴外部服務。
 */
test("接單 → 揀貨 → 出貨主流程與 RBAC 擋截", async ({ page }) => {
  // 儀表板 KPI 載入
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "儀表板" })).toBeVisible();
  const todayOrders = page.getByTestId("kpi-today-orders");
  await expect(todayOrders).not.toHaveText("");
  const before = Number((await todayOrders.textContent())?.replace(/,/g, ""));

  // 即時推播：模擬新訂單，KPI 即時 +1 且出現 toast
  await page.getByRole("button", { name: "立即模擬新訂單" }).click();
  await expect(page.getByText("新訂單進來了")).toBeVisible();
  await expect(todayOrders).toHaveText((before + 1).toLocaleString("zh-TW"));

  // 訂單管理：萬筆虛擬捲動 + 狀態篩選同步 URL
  await page.getByRole("link", { name: /訂單管理/ }).click();
  await expect(page.getByTestId("order-row").first()).toBeVisible();
  await page.getByTestId("status-filter").selectOption("paid");
  await expect(page).toHaveURL(/status=paid/);
  await expect(page.getByTestId("filtered-count")).toContainText("筆");

  // RBAC 路由層：切倉管角色，儀表板入口消失且被導向揀貨台
  await page.goto("/");
  await page.getByTestId("role-switch").selectOption("warehouse");
  await expect(page).toHaveURL(/\/picking/);
  await expect(page.getByRole("link", { name: /儀表板/ })).toHaveCount(0);

  // WMS 揀貨：逐項確認後出貨
  await expect(page.getByTestId("picking-task").first()).toBeVisible();
  const options = page.getByTestId("picking-items").getByRole("option");
  const confirmButton = page.getByTestId("confirm-item");
  const count = await options.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    await options.nth(i).click();
    await confirmButton.click();
  }
  const shipButton = page.getByTestId("ship-order");
  await expect(shipButton).toBeEnabled();
  await shipButton.click();
  await expect(page.getByText("訂單已出貨")).toBeVisible();

  // RBAC 元件層：唯讀角色出貨按鈕停用
  await page.getByTestId("role-switch").selectOption("readonly");
  await expect(page.getByTestId("ship-order")).toBeDisabled();
});
