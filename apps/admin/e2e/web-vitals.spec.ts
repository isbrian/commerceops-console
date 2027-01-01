import { expect, test, type Page } from "@playwright/test";

const ADMIN_PORT = process.env.PLAYWRIGHT_PORT ?? "3200";
const STOREFRONT_PORT = process.env.PLAYWRIGHT_STOREFRONT_PORT ?? "3201";
const ADMIN_ORIGIN = `http://localhost:${ADMIN_PORT}`;
const STOREFRONT_ORIGIN = `http://localhost:${STOREFRONT_PORT}`;

async function installSendBeaconSpy(page: Page) {
  await page.addInitScript(() => {
    const win = window as unknown as { __sendBeaconCount?: number };
    win.__sendBeaconCount = 0;
    const orig = navigator.sendBeacon?.bind(navigator);
    Object.defineProperty(navigator, "sendBeacon", {
      configurable: true,
      writable: true,
      value: (...args: Parameters<Navigator["sendBeacon"]>) => {
        win.__sendBeaconCount = (win.__sendBeaconCount ?? 0) + 1;
        return orig ? orig(...args) : false;
      },
    });
  });
}

async function tabUntilFocused(page: Page, testId: string, maxTabs = 150) {
  const target = page.getByTestId(testId);
  for (let i = 0; i < maxTabs; i++) {
    await page.keyboard.press("Tab");
    const focused = await target.evaluate((el) => el === document.activeElement);
    if (focused) return;
  }
  throw new Error(`無法在 ${maxTabs} 次 Tab 內聚焦到 [data-testid="${testId}"]`);
}

test.describe("Web Vitals 即時面板（隱私、量測與鍵盤操作）", () => {
  test("admin：零外送請求、零 sendBeacon、五項指標即時顯示與鍵盤 Tab/Enter/Esc", async ({
    page,
  }) => {
    await installSendBeaconSpy(page);

    const requestOrigins: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (url.startsWith("http://") || url.startsWith("https://")) {
        requestOrigins.push(new URL(url).origin);
      }
    });

    await page.goto("/");
    await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");

    const toggle = page.getByTestId("web-vitals-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    // 點擊頁面按鈕觸發互動（INP）
    await page.getByRole("button", { name: "收合側欄" }).click();

    // 鍵盤操作：Tab 到徽章 -> Enter 展開
    await page.locator("body").focus();
    await tabUntilFocused(page, "web-vitals-toggle");
    await page.keyboard.press("Enter");

    const panel = page.getByTestId("web-vitals-panel");
    await expect(panel).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    // LCP、FCP、TTFB、CLS、INP 皆有數值
    await expect(page.getByTestId("web-vital-value-LCP")).toHaveText(/\d+\s*ms/);
    await expect(page.getByTestId("web-vital-value-FCP")).toHaveText(/\d+\s*ms/);
    await expect(page.getByTestId("web-vital-value-TTFB")).toHaveText(/\d+\s*ms/);
    await expect(page.getByTestId("web-vital-value-CLS")).toHaveText(/\d+\.\d{3}/);
    await expect(page.getByTestId("web-vital-value-INP")).toHaveText(/\d+\s*ms/);

    // Esc 收合且焦點回到徽章
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();

    // 隱私驗證：所有請求同源且 sendBeacon 呼叫次數為 0
    const foreignRequests = requestOrigins.filter((origin) => origin !== ADMIN_ORIGIN);
    expect(foreignRequests, "不得發出任何非同源請求").toEqual([]);
    const beaconCount = await page.evaluate(
      () => (window as unknown as { __sendBeaconCount?: number }).__sendBeaconCount ?? -1,
    );
    expect(beaconCount).toBe(0);
  });

  test("storefront：零外送請求、零 sendBeacon、五項指標即時顯示與鍵盤 Tab/Enter/Esc", async ({
    page,
  }) => {
    await installSendBeaconSpy(page);

    const requestOrigins: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (url.startsWith("http://") || url.startsWith("https://")) {
        requestOrigins.push(new URL(url).origin);
      }
    });

    await page.goto(`${STOREFRONT_ORIGIN}/products/prod-tee`);
    await expect(page.getByRole("heading", { name: "有機棉素色 T 恤" })).toBeVisible();

    const toggle = page.getByTestId("web-vitals-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    // 點擊頁面按鈕觸發互動（INP）
    await page.getByRole("button", { name: /加入購物車/ }).click();

    // 鍵盤操作：Tab 到徽章 -> Enter 展開
    await page.locator("body").focus();
    await tabUntilFocused(page, "web-vitals-toggle");
    await page.keyboard.press("Enter");

    const panel = page.getByTestId("web-vitals-panel");
    await expect(panel).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    // LCP、FCP、TTFB、CLS、INP 皆有數值
    await expect(page.getByTestId("web-vital-value-LCP")).toHaveText(/\d+\s*ms/);
    await expect(page.getByTestId("web-vital-value-FCP")).toHaveText(/\d+\s*ms/);
    await expect(page.getByTestId("web-vital-value-TTFB")).toHaveText(/\d+\s*ms/);
    await expect(page.getByTestId("web-vital-value-CLS")).toHaveText(/\d+\.\d{3}/);
    await expect(page.getByTestId("web-vital-value-INP")).toHaveText(/\d+\s*ms/);

    // Esc 收合且焦點回到徽章
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();

    // 隱私驗證：所有請求同源且 sendBeacon 呼叫次數為 0
    const foreignRequests = requestOrigins.filter((origin) => origin !== STOREFRONT_ORIGIN);
    expect(foreignRequests, "不得發出任何非同源請求").toEqual([]);
    const beaconCount = await page.evaluate(
      () => (window as unknown as { __sendBeaconCount?: number }).__sendBeaconCount ?? -1,
    );
    expect(beaconCount).toBe(0);
  });
});
