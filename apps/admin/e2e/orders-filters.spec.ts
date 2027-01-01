import { expect, test } from "@playwright/test";

test("先打關鍵字再改狀態篩選，q 不遺失；帶 q 重新整理會還原", async ({ page }) => {
  await page.goto("/orders");
  await expect(page.getByTestId("order-row").first()).toBeVisible();
  const input = page.getByLabel("關鍵字搜尋");
  await input.fill("陳");
  await expect(page).toHaveURL(/q=%E9%99%B3/);
  await page.getByTestId("status-filter").selectOption("paid");
  await expect(page).toHaveURL(/status=paid/);
  await expect(page).toHaveURL(/q=%E9%99%B3/);
  await expect(input).toHaveValue("陳");
  const countText = await page.getByTestId("filtered-count").textContent();
  await page.reload();
  await expect(input).toHaveValue("陳");
  await expect(page.getByTestId("status-filter")).toHaveValue("paid");
  await expect(page.getByTestId("filtered-count")).toHaveText(countText ?? "");
  await input.fill("");
  await expect(page).not.toHaveURL(/q=/);
  await expect(page).toHaveURL(/status=paid/);
});

test("mock 電話為 09XX-ddd-ddd，可用 09XX 與數字片段搜尋", async ({ page }) => {
  await page.goto("/orders");
  await expect(page.getByTestId("order-row").first()).toBeVisible();
  const input = page.getByLabel("關鍵字搜尋");
  await input.fill("09XX");
  await expect(page.getByTestId("filtered-count")).not.toHaveText(/篩選結果 0 筆/);
  await page.getByTestId("order-row").first().click();
  const dialog = page.getByRole("dialog", { name: /訂單 .* 詳情/ });
  const meta = await dialog.locator("header p").first().textContent();
  const phone = meta?.match(/09XX-\d{3}-\d{3}/)?.[0];
  expect(phone, `抽屜電話欄位：${meta}`).toBeTruthy();
  expect(meta).not.toMatch(/09\d{8}/);
  await page.keyboard.press("Escape");
  await input.fill(phone!.slice(-7));
  await expect(page.getByTestId("order-row").first()).toBeVisible();
});
