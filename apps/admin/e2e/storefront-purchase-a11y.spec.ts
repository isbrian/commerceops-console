import { expect, test } from "@playwright/test";

const STOREFRONT_PORT = process.env.PLAYWRIGHT_STOREFRONT_PORT ?? "3201";
const STOREFRONT_URL = `http://localhost:${STOREFRONT_PORT}`;

/**
 * Storefront 規格選擇 radiogroup 鍵盤與無障礙 E2E：
 * - roving tabindex：只有選中項 tabIndex=0，其餘 -1
 * - 方向鍵切換選取並循環，跳過 aria-disabled="true" 的缺貨項
 * - 點擊 aria-disabled="true" 不得選取
 * - 加入購物車後 aria-live 區域更新朗讀文字
 */
test("Storefront 規格選擇：方向鍵切換、跳過 aria-disabled、Tab 只停選中項", async ({ page }) => {
  await page.goto(`${STOREFRONT_URL}/products/prod-tee`);
  await expect(page.getByRole("heading", { name: "有機棉素色 T 恤" })).toBeVisible();

  const colorGroup = page.getByRole("radiogroup", { name: "顏色" });
  const sizeGroup = page.getByRole("radiogroup", { name: "尺寸" });

  // 初始選擇：黑色 / S
  const blackRadio = colorGroup.getByRole("radio", { name: "黑色" });
  const whiteRadio = colorGroup.getByRole("radio", { name: "白色" });
  const blueRadio = colorGroup.getByRole("radio", { name: "霧藍色" });

  await expect(blackRadio).toHaveAttribute("aria-checked", "true");
  await expect(blackRadio).toHaveAttribute("tabindex", "0");
  await expect(whiteRadio).toHaveAttribute("tabindex", "-1");
  await expect(blueRadio).toHaveAttribute("tabindex", "-1");

  // 方向鍵切換顏色：黑色 → 白色 → 霧藍色
  await blackRadio.focus();
  await page.keyboard.press("ArrowRight");
  await expect(whiteRadio).toBeFocused();
  await expect(whiteRadio).toHaveAttribute("aria-checked", "true");
  await expect(whiteRadio).toHaveAttribute("tabindex", "0");
  await expect(blackRadio).toHaveAttribute("tabindex", "-1");

  await page.keyboard.press("ArrowRight");
  await expect(blueRadio).toBeFocused();
  await expect(blueRadio).toHaveAttribute("aria-checked", "true");

  // 選中「霧藍色」時，尺寸 L 為缺貨（aria-disabled="true"，非 HTML disabled）
  const sRadio = sizeGroup.getByRole("radio", { name: "S" });
  const mRadio = sizeGroup.getByRole("radio", { name: "M" });
  const lRadio = sizeGroup.getByRole("radio", { name: /L/ });

  await expect(lRadio).toHaveAttribute("aria-disabled", "true");
  await expect(lRadio).not.toHaveAttribute("disabled");

  // 點擊 aria-disabled 的 L 不得切換選取（Playwright 預設 click 會等 aria-disabled 解除，故用 force: true 模擬實際點擊）
  await lRadio.click({ force: true });
  await expect(lRadio).toHaveAttribute("aria-checked", "false");
  await expect(sRadio).toHaveAttribute("aria-checked", "true");

  // Tab 從顏色選中項離開，應直接停在尺寸的選中項 S（不經過其他未選中 radio）
  await blueRadio.focus();
  await page.keyboard.press("Tab");
  await expect(sRadio).toBeFocused();

  // 在尺寸群組按 ArrowRight：S → M →（跳過 aria-disabled 的 L）循環回 S
  await page.keyboard.press("ArrowRight");
  await expect(mRadio).toBeFocused();
  await expect(mRadio).toHaveAttribute("aria-checked", "true");

  await page.keyboard.press("ArrowRight");
  await expect(sRadio).toBeFocused();
  await expect(sRadio).toHaveAttribute("aria-checked", "true");

  // 按 ArrowLeft 反向也跳過 L，從 S 循環到 M
  await page.keyboard.press("ArrowLeft");
  await expect(mRadio).toBeFocused();
  await expect(mRadio).toHaveAttribute("aria-checked", "true");

  // 加入購物車後，可見計數與 aria-live 文字同步更新
  const liveRegion = page.locator("header [aria-live='polite']");
  await expect(liveRegion).toHaveText("購物車目前共 0 件商品");
  await page.getByRole("button", { name: "加入購物車" }).click();
  await expect(page.getByTestId("cart-count")).toHaveText("1");
  await expect(liveRegion).toHaveText("購物車目前共 1 件商品");
});
