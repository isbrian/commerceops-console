import { expect, test } from "@playwright/test";

// 覆寫 playwright.config.ts 的預設 storageState，回到全新造訪狀態
test.use({ storageState: { cookies: [], origins: [] } });

test("首次造訪自動開啟、關閉後重整不自動開、頂欄按鈕重開與 Esc 關閉焦點回歸", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");

  const panel = page.getByTestId("demo-guide-panel");
  const toggleBtn = page.getByTestId("demo-guide-toggle");

  // 1. 首次造訪自動顯示，且桌機不搶焦點
  await expect(panel).toBeVisible();
  await expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("heading", { name: "5 分鐘 Demo 導覽" })).not.toBeFocused();

  // 2. 關閉後重整不再自動顯示
  await page.getByTestId("demo-guide-close").click();
  await expect(panel).toBeHidden();
  await expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
  await expect(toggleBtn).toBeFocused();

  // 直接讀取一次 localStorage（不用 poll），確認關閉當下已同步寫入 dismissed: true
  const savedAfterClose = await page.evaluate(() =>
    window.localStorage.getItem("commerceops:demo-guide"),
  );
  expect(savedAfterClose).not.toBeNull();
  expect(JSON.parse(savedAfterClose!)).toMatchObject({ dismissed: true });

  await page.reload();
  await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");
  await expect(toggleBtn).toBeVisible();
  // 等待動態模組載入穩定後確認未自動開啟
  await expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toBeHidden();

  // 3. 按頂欄按鈕重新打開 → 焦點移到面板標題 → Esc 關閉後焦點回到按鈕
  await toggleBtn.click();
  await expect(panel).toBeVisible();
  await expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("heading", { name: "5 分鐘 Demo 導覽" })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
  await expect(toggleBtn).toBeFocused();
});

test("自動偵測至少 3 個步驟完成且重整後進度保留", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");

  const panel = page.getByTestId("demo-guide-panel");
  await expect(panel).toBeVisible();

  const step1Checkbox = page.getByTestId("demo-step-realtime-order").getByRole("checkbox");
  const step3Checkbox = page.getByTestId("demo-step-rbac-role-switch").getByRole("checkbox");
  const step4Checkbox = page.getByTestId("demo-step-optimistic-rollback").getByRole("checkbox");

  // 1. 立即模擬新訂單 → 步驟 1 自動勾選
  await expect(page.getByTestId("realtime-status")).toContainText("已連線");
  await page.getByRole("button", { name: "立即模擬新訂單" }).click();
  await expect(step1Checkbox).toBeChecked();

  // 2. 切角色（切到唯讀再切回營運）→ 步驟 3 自動勾選
  const roleSwitch = page.getByTestId("role-switch");
  await roleSwitch.selectOption("readonly");
  await expect(step3Checkbox).toBeChecked();
  await roleSwitch.selectOption("ops");

  // 3. 開「模擬 API 失敗」後到 /orders 鎖定已付款未鎖定訂單 → 步驟 4 自動勾選
  const simFailure = page.getByLabel("模擬 API 失敗（演回滾）");
  await simFailure.check();

  try {
    await page.getByRole("link", { name: /訂單管理/ }).click();
    await expect(page).toHaveURL(/\/orders/);
    await expect(page.getByTestId("order-row").first()).toBeVisible();

    await page.getByTestId("status-filter").selectOption("paid");
    await expect(page).toHaveURL(/status=paid/);

    const unlockedRow = page.getByTestId("order-row").filter({ hasText: "未鎖定" }).first();
    await expect(unlockedRow).toBeVisible();
    await unlockedRow.click();

    const detailDialog = page.getByRole("dialog", { name: /訂單 .* 詳情/ });
    await expect(detailDialog).toBeVisible();
    const lockButton = detailDialog.getByTestId("lock-inventory");
    await expect(lockButton).toBeEnabled();

    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 200);
    await lockButton.click();
    await page.clock.runFor(650);

    await expect(page.getByText("庫存鎖定失敗", { exact: true })).toBeVisible();
    await page.clock.resume();
    await page.keyboard.press("Escape");
    await expect(detailDialog).toBeHidden();

    await expect(step4Checkbox).toBeChecked();
    await expect(page.getByTestId("demo-guide-progress")).toContainText("3／9 完成");

    // 關閉後重整，再打開確認進度仍在
    await page.getByTestId("demo-guide-close").click();
    await expect(panel).toBeHidden();

    // 直接讀取一次 localStorage（不用 poll），確認進度與 dismissed 在 reload 前已同步寫入
    const savedBeforeReload = await page.evaluate(() =>
      window.localStorage.getItem("commerceops:demo-guide"),
    );
    expect(savedBeforeReload).not.toBeNull();
    const parsedBeforeReload = JSON.parse(savedBeforeReload!) as {
      dismissed: boolean;
      done: string[];
    };
    expect(parsedBeforeReload.dismissed).toBe(true);
    expect(parsedBeforeReload.done).toEqual(
      expect.arrayContaining(["realtime-order", "rbac-role-switch", "optimistic-rollback"]),
    );

    await page.reload();
    await expect(page.getByTestId("order-row").first()).toBeVisible();
    await page.getByTestId("demo-guide-toggle").click();
    await expect(panel).toBeVisible();
    await expect(step1Checkbox).toBeChecked();
    await expect(step3Checkbox).toBeChecked();
    await expect(step4Checkbox).toBeChecked();
    await expect(page.getByTestId("demo-guide-progress")).toContainText("3／9 完成");
  } finally {
    await page.clock.resume();
    if (await simFailure.isChecked()) {
      await simFailure.uncheck();
    }
  }
});

test("localStorage 內容損壞時不 crash 且導覽可正常開啟", async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (err) => pageErrors.push(err));

  // 情境 1：非 JSON 字串
  await page.addInitScript(() => {
    window.localStorage.setItem("commerceops:demo-guide", "{oops");
  });
  await page.goto("/");
  await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");
  await expect(page.getByTestId("demo-guide-panel")).toBeVisible();
  expect(pageErrors).toEqual([]);

  // 情境 2：done 型別錯誤
  await page.addInitScript(() => {
    window.localStorage.setItem("commerceops:demo-guide", '{"version":1,"done":"x"}');
  });
  await page.reload();
  await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");
  await expect(page.getByTestId("demo-guide-panel")).toBeVisible();
  await expect(page.getByTestId("demo-guide-progress")).toContainText("0／9 完成");
  expect(pageErrors).toEqual([]);
});

test("390px 手機版以底部抽屜顯示、可關閉且無水平捲動", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "儀表板" })).toBeVisible();

  const toggleBtn = page.getByTestId("demo-guide-toggle");
  await expect(toggleBtn).toBeVisible();
  const toggleBox = await toggleBtn.boundingBox();
  expect(toggleBox).not.toBeNull();
  expect(toggleBox!.width).toBeGreaterThanOrEqual(44);
  expect(toggleBox!.height).toBeGreaterThanOrEqual(44);

  // 底部抽屜為原生 <dialog open>
  const dialog = page.locator("dialog#demo-guide-panel[open]");
  await expect(dialog).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("hidden");

  // 關閉後頁面無水平溢位且焦點回到頂欄按鈕
  await page.getByTestId("demo-guide-close").click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  await expect(toggleBtn).toBeFocused();

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
});
