import { expect, test } from "@playwright/test";

const STOREFRONT_PORT = process.env.PLAYWRIGHT_STOREFRONT_PORT ?? "3201";
const STOREFRONT_URL = `http://localhost:${STOREFRONT_PORT}`;

/**
 * SEO / noindex 與前後台互連 E2E：
 * - admin（3200）與 storefront（3201）在預設 demo 模式下，/robots.txt 皆含 Disallow: /
 * - 兩站首頁的 <meta name="robots"> 皆含 noindex
 * - storefront 頁尾後台連結指向預設 http://localhost:3000，admin 側欄前台連結指向預設 http://localhost:3001
 */
test("兩站 /robots.txt 在預設模式下皆回傳 Disallow: /", async ({ request }) => {
  const adminRes = await request.get("/robots.txt");
  expect(adminRes.status()).toBe(200);
  const adminBody = await adminRes.text();
  expect(adminBody).toMatch(/user-agent:\s*\*/i);
  expect(adminBody).toContain("Disallow: /");

  const storefrontRes = await request.get(`${STOREFRONT_URL}/robots.txt`);
  expect(storefrontRes.status()).toBe(200);
  const storefrontBody = await storefrontRes.text();
  expect(storefrontBody).toMatch(/user-agent:\s*\*/i);
  expect(storefrontBody).toContain("Disallow: /");
});

test("兩站首頁 meta robots 含 noindex，且前後台互連 href 正確", async ({ page }) => {
  // Admin 首頁
  await page.goto("/");
  const adminRobotsMeta = page.locator('meta[name="robots"]');
  await expect(adminRobotsMeta).toHaveAttribute("content", /noindex/i);

  const storefrontLink = page
    .locator("aside")
    .getByRole("link", { name: /前台 Storefront.*新分頁開啟/ });
  await expect(storefrontLink).toBeVisible();
  await expect(storefrontLink).toHaveAttribute("href", "http://localhost:3001");
  await expect(storefrontLink).toHaveAttribute("target", "_blank");
  await expect(storefrontLink).toHaveAttribute("rel", /noopener/);

  // Storefront 首頁
  await page.goto(`${STOREFRONT_URL}/`);
  const storefrontRobotsMeta = page.locator('meta[name="robots"]');
  await expect(storefrontRobotsMeta).toHaveAttribute("content", /noindex/i);

  const adminLink = page.locator("footer").getByRole("link", { name: /後台管理 Demo.*新分頁開啟/ });
  await expect(adminLink).toBeVisible();
  await expect(adminLink).toHaveAttribute("href", "http://localhost:3000");
  await expect(adminLink).toHaveAttribute("target", "_blank");
  await expect(adminLink).toHaveAttribute("rel", /noopener/);
});
