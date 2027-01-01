import { expect, test } from "@playwright/test";

/**
 * 手機版 smoke E2E（iPhone 13 390×844）：
 * 涵蓋手機抽屜鍵盤/Esc/背景點擊/換頁自動關閉、觸控目標尺寸、
 * 切角色、模擬新訂單、開訂單詳情。
 */
test("手機版主流程：抽屜導航、切角色、模擬新訂單、開訂單詳情", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "儀表板" })).toBeVisible();

  // 驗證觸控目標尺寸（漢堡按鈕與角色切換至少 44×44 px）
  const hamburger = page.getByTestId("mobile-nav-toggle");
  await expect(hamburger).toBeVisible();
  const hamburgerBox = await hamburger.boundingBox();
  expect(hamburgerBox).not.toBeNull();
  expect(hamburgerBox!.width).toBeGreaterThanOrEqual(44);
  expect(hamburgerBox!.height).toBeGreaterThanOrEqual(44);

  const roleSwitch = page.getByTestId("role-switch");
  const roleBox = await roleSwitch.boundingBox();
  expect(roleBox).not.toBeNull();
  expect(roleBox!.width).toBeGreaterThanOrEqual(44);
  expect(roleBox!.height).toBeGreaterThanOrEqual(44);

  // 1. 手機抽屜：鍵盤開啟 → 背景捲動鎖定 → 導覽觸控目標 ≥ 44px → Esc 關閉且焦點回漢堡按鈕
  await hamburger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.locator("#mobile-nav-dialog");
  await expect(dialog).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("hidden");

  const ordersNavLink = dialog.getByRole("link", { name: /訂單管理/ });
  const navBox = await ordersNavLink.boundingBox();
  expect(navBox).not.toBeNull();
  expect(navBox!.height).toBeGreaterThanOrEqual(44);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  await expect(hamburger).toBeFocused();

  // 點背景關閉抽屜，焦點同樣回到漢堡按鈕
  await hamburger.click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(360, 400);
  await expect(dialog).toBeHidden();
  await expect(hamburger).toBeFocused();

  // 2. 模擬新訂單（展開頂欄模擬控制區 → 觸發推播 → KPI +1 且出現 toast）
  const todayOrders = page.getByTestId("kpi-today-orders");
  await expect(todayOrders).not.toHaveText("");
  const before = Number((await todayOrders.textContent())?.replace(/,/g, ""));

  await page.getByTestId("sim-controls-toggle").click();
  await page.getByRole("button", { name: "立即模擬新訂單" }).click();
  await expect(page.getByText("新訂單進來了")).toBeVisible();
  await expect(todayOrders).toHaveText((before + 1).toLocaleString("zh-TW"));

  // 3. 切角色：唯讀角色金額遮罩，再切回營運
  await roleSwitch.selectOption("readonly");
  await expect(page.getByTestId("kpi-revenue")).toHaveText("NT$ ••••");
  await roleSwitch.selectOption("ops");
  await expect(page.getByTestId("kpi-revenue")).not.toHaveText("NT$ ••••");

  // 4. 開抽屜導航至訂單管理（換頁後抽屜自動關閉）並開啟訂單詳情
  await hamburger.click();
  await expect(dialog).toBeVisible();
  await ordersNavLink.click();
  await expect(page).toHaveURL(/\/orders/);
  await expect(dialog).toBeHidden();

  const firstRow = page.getByTestId("order-row").first();
  await expect(firstRow).toBeVisible();
  await firstRow.click();
  const detailDialog = page.getByRole("dialog", { name: /訂單 .* 詳情/ });
  await expect(detailDialog).toBeVisible();
  await expect(detailDialog.getByTestId("lock-inventory")).toBeVisible();
  await detailDialog.getByRole("button", { name: "關閉", exact: true }).click();
  await expect(detailDialog).toBeHidden();
});
