import { expect, test } from "@playwright/test";

/**
 * 訂單搜尋 IME 組字與 URL 同步 E2E：
 * - 用 CDP Input.imeSetComposition + Input.insertText 模擬中文注音組字輸入「陳小明」
 * - 組字期間不寫 URL，提交後輸入框值、篩選結果、URL q 皆正確
 * - 打字期間不觸發任何 Next.js RSC 請求（rsc header 或 _rsc query）
 * - 切換狀態篩選時保留 q；帶 ?q=陳小明 重新整理可還原輸入框與結果
 */
test("訂單搜尋：IME 組字不掉字、不觸發 RSC 請求、URL 與篩選同步", async ({ page }) => {
  await page.goto("/orders");
  await expect(page.getByTestId("order-row").first()).toBeVisible();

  const searchInput = page.getByLabel("關鍵字搜尋");
  await searchInput.click();

  const rscRequests: string[] = [];
  page.on("request", (req) => {
    const headers = req.headers();
    const url = new URL(req.url());
    if ("rsc" in headers || url.searchParams.has("_rsc")) {
      rscRequests.push(`${req.method()} ${req.url()}`);
    }
  });

  const cdp = await page.context().newCDPSession(page);

  // 模擬注音組字「陳」：組字中不應寫入 URL
  await cdp.send("Input.imeSetComposition", {
    text: "ㄔ",
    selectionStart: 1,
    selectionEnd: 1,
  });
  await cdp.send("Input.imeSetComposition", {
    text: "ㄔㄣˊ",
    selectionStart: 3,
    selectionEnd: 3,
  });
  expect(new URL(page.url()).searchParams.get("q")).toBeNull();

  await cdp.send("Input.insertText", { text: "陳" });

  // 模擬注音組字「小明」
  await cdp.send("Input.imeSetComposition", {
    text: "ㄒ",
    selectionStart: 1,
    selectionEnd: 1,
  });
  await cdp.send("Input.imeSetComposition", {
    text: "ㄒㄧㄠˇ",
    selectionStart: 4,
    selectionEnd: 4,
  });
  await cdp.send("Input.insertText", { text: "小明" });

  await expect(searchInput).toHaveValue("陳小明");
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("陳小明");

  // 篩選結果應包含陳小明且筆數遠小於 10,000（以 expect.poll 等待 useDeferredValue 提交）
  const readFilteredCount = async () => {
    const text = await page.getByTestId("filtered-count").textContent();
    const match = text?.match(/([\d,]+)\s*筆/);
    return match ? Number(match[1]!.replace(/,/g, "")) : -1;
  };
  await expect.poll(readFilteredCount).toBeLessThan(1000);
  expect(await readFilteredCount()).toBeGreaterThan(0);
  await expect(page.getByTestId("order-row").first()).toContainText("陳小明");

  // 打字期間不得觸發 RSC 請求
  expect(rscRequests).toEqual([]);

  // 切換狀態篩選時不得遺失 q
  await page.getByTestId("status-filter").selectOption("paid");
  await expect.poll(() => new URL(page.url()).searchParams.get("status")).toBe("paid");
  expect(new URL(page.url()).searchParams.get("q")).toBe("陳小明");

  // 帶 ?q=陳小明 重新整理，輸入框與結果須還原
  await page.goto("/orders?q=%E9%99%B3%E5%B0%8F%E6%98%8E");
  await expect(page.getByTestId("order-row").first()).toBeVisible();
  await expect(searchInput).toHaveValue("陳小明");
  await expect(page.getByTestId("order-row").first()).toContainText("陳小明");
});
