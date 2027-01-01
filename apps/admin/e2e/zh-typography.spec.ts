import { expect, test } from "@playwright/test";

const STOREFRONT_PORT = process.env.PLAYWRIGHT_STOREFRONT_PORT ?? "3201";
const STOREFRONT_URL = `http://localhost:${STOREFRONT_PORT}`;

const CJK_SPACE_PATTERN = /([㐀-鿿，。、；：！？）」』])[ ]+([㐀-鿿（「『])/g;

test("中文排版回歸：storefront 首頁、商品頁與 admin 儀表板不得出現中文字間半形空格", async ({
  page,
}) => {
  const targets = [
    {
      label: "storefront /",
      url: `${STOREFRONT_URL}/`,
      ready: () => page.getByRole("heading", { level: 1 }),
    },
    {
      label: "storefront /products/prod-tee",
      url: `${STOREFRONT_URL}/products/prod-tee`,
      ready: () => page.getByRole("heading", { name: "有機棉素色 T 恤" }),
    },
    {
      label: "admin /",
      url: "/",
      ready: () => page.getByTestId("kpi-today-orders"),
    },
  ];

  for (const target of targets) {
    await page.goto(target.url);
    await expect(target.ready()).toBeVisible();
    if (target.label === "admin /") {
      await expect(page.getByTestId("kpi-today-orders")).not.toHaveText("");
    }

    const bodyText = await page.evaluate(() => document.body.innerText);
    const matches = Array.from(bodyText.matchAll(CJK_SPACE_PATTERN), (m) => m[0]);
    expect(matches, `${target.label} 發現中文字間半形空格：${matches.join(" | ")}`).toEqual([]);
  }
});
