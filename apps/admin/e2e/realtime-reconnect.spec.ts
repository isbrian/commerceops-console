import { expect, test } from "@playwright/test";

/**
 * WebSocket 自動重連與事件補送 E2E：
 * - 全程以 Playwright page.clock 凍結時間並僅用 runFor 推進確定的毫秒數（不依賴測試用 URL flag）。
 * - 排除即時推播干擾依據：RealtimeSimulator 預設推播間隔為 15,000ms，且於重連成功（establishConnection）
 *   時才重新啟動 liveTimer。本測試在偵測到「已連線」後立即停止 1,000ms 步進，後續僅再推進 300ms 等待
 *   fetchOrderEventsSince（150ms mock 延遲）與 200ms 供頁內路由切換，重連後總計經過 < 1,500ms，
 *   遠小於 15,000ms，確定不會在斷言期間插入額外的即時推播訂單。
 */
test("模擬斷線 10 秒 → 重連中與倒數 → 自動恢復補送 N 筆 → 訂單總數與可視列去重、KPI 正確", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");

  const todayOrders = page.getByTestId("kpi-today-orders");
  await expect(todayOrders).not.toHaveText("");
  const statusEl = page.getByTestId("realtime-status");
  await expect(statusEl).toContainText("已連線");

  const beforeTodayOrders = Number((await todayOrders.textContent())?.replace(/,/g, ""));
  expect(Number.isFinite(beforeTodayOrders)).toBe(true);

  try {
    // 全程凍結時鐘：預留 500ms 緩衝避免 pauseAt 落後於即時時鐘（遠小於 15s 即時推播間隔）
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 500);

    // 切到 /orders 並記下「篩選結果 X 筆」
    await page.getByRole("link", { name: /訂單管理/ }).click();
    await page.clock.runFor(200);
    await expect(page).toHaveURL(/\/orders/);
    await expect(page.getByTestId("order-row").first()).toBeVisible();

    const filteredCountEl = page.getByTestId("filtered-count");
    const beforeCountMatch = ((await filteredCountEl.textContent()) ?? "").match(
      /篩選結果 ([\d,]+) 筆/,
    );
    expect(beforeCountMatch).not.toBeNull();
    const beforeCount = Number(beforeCountMatch![1]!.replace(/,/g, ""));
    expect(beforeCount).toBeGreaterThan(0);

    // 觸發 10 秒斷線，立即驗證第 1 次重試與倒數
    await page.getByRole("button", { name: "模擬斷線 10 秒（補送示範）" }).click();
    await expect(statusEl).toContainText("重連中（第 1 次");
    await expect(statusEl).toContainText(/\d+ 秒後）/);
    await expect(page.getByRole("button", { name: "立即重連" })).toBeVisible();

    // 每次推進 1 秒直到 outage 結束後的下一次退避重試成功（最長 10s outage + 30s 上限）
    let reconnected = false;
    for (let step = 0; step < 45; step++) {
      await page.clock.runFor(1000);
      const text = (await statusEl.textContent()) ?? "";
      if (text.includes("已連線")) {
        reconnected = true;
        break;
      }
    }
    expect(reconnected).toBe(true);

    // 推進 300ms 讓 fetchOrderEventsSince（150ms mock 延遲）完成補送與 toast 呈現
    await page.clock.runFor(300);

    await expect(statusEl).toContainText("已連線");
    const backfillToast = page.getByText(/斷線期間補送 \d+ 筆/).first();
    await expect(backfillToast).toBeVisible();

    const toastText = (await backfillToast.textContent()) ?? "";
    const match = toastText.match(/斷線期間補送 (\d+) 筆/);
    expect(match).not.toBeNull();
    const backfilledCount = Number(match![1]);
    expect(backfilledCount).toBeGreaterThan(0);

    // 驗證總筆數精準增加 N（若發生重複插入，總數會大於 X + N）
    await expect(filteredCountEl).toHaveText(
      `篩選結果 ${(beforeCount + backfilledCount).toLocaleString("zh-TW")} 筆`,
    );

    // 驗證列表最上方目前畫面上可視列（不捲動）訂單代碼互不重複
    const visibleCodes = await page
      .getByTestId("order-row")
      .evaluateAll((nodes) =>
        nodes
          .map((node) => node.textContent?.match(/CO\d+/)?.[0] ?? "")
          .filter((code): code is string => code.length > 0),
      );
    expect(visibleCodes.length).toBeGreaterThan(0);
    expect(new Set(visibleCodes).size).toBe(visibleCodes.length);

    // 回到儀表板（此時距重連仍 < 1,500ms << 15,000ms），驗證 KPI 今日訂單數 = 原值 + N
    await page.getByRole("link", { name: /儀表板/ }).click();
    await page.clock.runFor(200);
    await expect(page).toHaveURL(/\/$/);
    await expect(todayOrders).toHaveText(
      (beforeTodayOrders + backfilledCount).toLocaleString("zh-TW"),
    );
  } finally {
    await page.clock.resume();
  }
});
