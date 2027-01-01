import { expect, test } from "@playwright/test";

/**
 * 失敗劇情與樂觀回滾 E2E：
 * 一律透過頂欄 UI 開關「模擬 API 失敗（演回滾）」觸發，不直接改 store 或 localStorage。
 * 樂觀更新（鎖庫存 600ms、出貨 500ms）以 page.clock 凍結計時器，推進至「API 延遲 + 50ms」，
 * 在 onSettled 觸發的 fetchOrders（180ms）回來前驗證畫面已由 onError 回滾，避免事後 refetch 掩蓋缺陷。
 */

test("鎖庫存失敗回滾：出現錯誤 toast、徽章回到未鎖定、按鈕重啟，關掉模擬後可重鎖成功", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/orders");
  await expect(page.getByTestId("order-row").first()).toBeVisible();

  await page.getByTestId("status-filter").selectOption("paid");
  await expect(page).toHaveURL(/status=paid/);

  const simFailure = page.getByLabel("模擬 API 失敗（演回滾）");
  await simFailure.check();

  try {
    const unlockedRow = page.getByTestId("order-row").filter({ hasText: "未鎖定" }).first();
    await expect(unlockedRow).toBeVisible();
    const orderCode = (await unlockedRow.textContent())?.match(/CO\d+/)?.[0];
    expect(orderCode).toBeTruthy();

    await unlockedRow.click();
    const dialog = page.getByRole("dialog", { name: new RegExp(`訂單 ${orderCode} 詳情`) });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("庫存未鎖定")).toBeVisible();

    const lockButton = dialog.getByTestId("lock-inventory");
    await expect(lockButton).toBeEnabled();

    // 凍結時鐘後點擊，推進 650ms（lockInventory 600ms + 50ms < fetchOrders 180ms）
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 200);
    await lockButton.click();
    await page.clock.runFor(650);

    // refetch 尚未完成前，onError 回滾與錯誤 toast 必須已反映於 DOM
    await expect(page.getByText("庫存鎖定失敗", { exact: true })).toBeVisible();
    await expect(dialog.getByText("庫存未鎖定")).toBeVisible();
    await expect(lockButton).toBeEnabled();
    await expect(lockButton).toHaveText("鎖定庫存（樂觀更新）");

    // 恢復時鐘讓 refetch 與後續流程照常執行
    await page.clock.resume();
    await expect(dialog.getByText("庫存未鎖定")).toBeVisible();
    await expect(lockButton).toBeEnabled();
    await expect(lockButton).toHaveText("鎖定庫存（樂觀更新）");

    // 關閉抽屜後關掉模擬失敗，再重開同一筆訂單鎖定應成功
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await simFailure.uncheck();

    const sameRow = page.getByTestId("order-row").filter({ hasText: orderCode! }).first();
    await expect(sameRow).toContainText("未鎖定");
    await sameRow.click();
    await expect(dialog).toBeVisible();
    await dialog.getByTestId("lock-inventory").click();

    await expect(page.getByText("庫存已鎖定", { exact: true }).first()).toBeVisible();
    await expect(dialog.getByTestId("lock-inventory")).toBeDisabled();
    await expect(dialog.getByTestId("lock-inventory")).toHaveText("庫存已鎖定");
  } finally {
    await page.clock.resume();
    if ((await page.locator("dialog[open]").count()) > 0) {
      await page.keyboard.press("Escape");
    }
    if (await simFailure.isChecked()) {
      await simFailure.uncheck();
    }
  }
});

test("出貨失敗回滾：揀貨確認全部品項後出貨失敗，出現錯誤 toast 且訂單仍在揀貨佇列", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/picking");
  const firstTask = page.getByTestId("picking-task").first();
  await expect(firstTask).toBeVisible();

  const orderCode = (await firstTask.textContent())?.match(/CO\d+/)?.[0];
  expect(orderCode).toBeTruthy();

  const simFailure = page.getByLabel("模擬 API 失敗（演回滾）");
  await simFailure.check();

  try {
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

    // 凍結時鐘後點擊，推進 550ms（shipOrder 500ms + 50ms < fetchOrders 180ms）
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 200);
    await shipButton.click();
    await page.clock.runFor(550);

    // refetch 尚未完成前，onError 回滾與錯誤 toast 必須已反映於 DOM
    await expect(page.getByText("出貨失敗", { exact: true })).toBeVisible();
    await expect(
      page.getByTestId("picking-task").filter({ hasText: orderCode! }).first(),
    ).toBeVisible();

    // 恢復時鐘後最終狀態維持一致
    await page.clock.resume();
    await expect(
      page.getByTestId("picking-task").filter({ hasText: orderCode! }).first(),
    ).toBeVisible();
  } finally {
    await page.clock.resume();
    if (await simFailure.isChecked()) {
      await simFailure.uncheck();
    }
  }
});

test("商品儲存失敗：出現錯誤 toast、留在表單頁、輸入值仍在且重整前草稿行為不變", async ({
  page,
}) => {
  await page.goto("/products/prod-tee");
  await expect(page.getByRole("heading", { name: "編輯商品" })).toBeVisible();
  await expect(page.getByTestId("sku-row")).toHaveCount(9);

  const simFailure = page.getByLabel("模擬 API 失敗（演回滾）");
  await simFailure.check();

  try {
    const nameInput = page.getByLabel("商品名稱 *");
    const editedName = "有機棉素色 T 恤（儲存失敗測試）";
    await nameInput.fill(editedName);

    // 等待 debounce 800ms 草稿自動保存完成
    await expect(page.getByText(/草稿已自動保存/)).toBeVisible();
    await expect(page.getByText("有未儲存變更（草稿自動保存中）")).toBeVisible();

    await page.getByTestId("save-product").click();

    await expect(page.getByText("商品儲存失敗", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/products\/prod-tee$/);
    await expect(nameInput).toHaveValue(editedName);
    await expect(page.getByText("有未儲存變更（草稿自動保存中）")).toBeVisible();

    const storedDraft = await page.evaluate(() =>
      window.localStorage.getItem("commerceops:product-draft:prod-tee"),
    );
    expect(storedDraft).toContain(editedName);
  } finally {
    if (await simFailure.isChecked()) {
      await simFailure.uncheck();
    }
    await page.evaluate(() => {
      window.localStorage.removeItem("commerceops:product-draft:prod-tee");
    });
  }
});
