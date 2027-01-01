import { expect, test } from "@playwright/test";

/**
 * Design System 展示頁存取權限與入口 E2E：
 * 驗證三種角色（ops / warehouse / readonly）皆可於側欄看到 Design System 入口並進入頁面，
 * 且頁面上的 Toast 示範可觸發共用 ToastViewport；同時驗證手機抽屜入口可正常導航。
 */
test.describe("Design System 入口與跨角色存取", () => {
  const ROLES = [
    { value: "ops", label: "營運" },
    { value: "warehouse", label: "倉管" },
    { value: "readonly", label: "唯讀" },
  ] as const;

  for (const role of ROLES) {
    test(`${role.label}（${role.value}）看得到側欄入口且可進入 /design-system`, async ({
      page,
    }) => {
      await page.goto("/orders");
      await page.getByTestId("role-switch").selectOption(role.value);

      const dsLink = page.locator("aside").getByRole("link", { name: "Design System" });
      await expect(dsLink).toBeVisible();
      await dsLink.click();

      await expect(page).toHaveURL(/\/design-system$/);
      await expect(page.getByRole("heading", { name: "Design System 展示頁" })).toBeVisible();
      await expect(page.getByTestId("ds-colors")).toBeVisible();
    });
  }

  test("Toast 示範按鈕可觸發共用 ToastViewport", async ({ page }) => {
    await page.goto("/design-system");
    await page.getByRole("button", { name: "觸發 Success Toast" }).click();
    await expect(page.getByText("操作成功（示範）")).toBeVisible();
  });

  test("手機版 390×844 抽屜內可進入 /design-system", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByTestId("mobile-nav-toggle").click();

    const dialog = page.locator("#mobile-nav-dialog");
    await expect(dialog).toBeVisible();
    const dsLink = dialog.getByRole("link", { name: "Design System" });
    await expect(dsLink).toBeVisible();
    await dsLink.click();

    await expect(page).toHaveURL(/\/design-system$/);
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { name: "Design System 展示頁" })).toBeVisible();
  });
});
