import { expect, test } from "@playwright/test";

/**
 * 商品流程 E2E：列表 → 編輯 → 新增規格值（矩陣展開且保留既有值）
 * → 批次填價 → 儲存成功回列表 → 唯讀角色不可編輯。
 * 資料全為合成 mock。
 */
test("SKU 規格矩陣：改規格值 → 批次填價 → 儲存 → 唯讀擋截", async ({ page }) => {
  await page.goto("/products");
  await expect(page.getByRole("heading", { name: "商品管理" })).toBeVisible();
  await expect(page.getByTestId("product-row").first()).toBeVisible();

  // 進入 T 恤編輯（顏色 3 × 尺寸 3 = 9 列）
  await page.getByRole("link", { name: "有機棉素色 T 恤" }).click();
  await expect(page.getByRole("heading", { name: "編輯商品" })).toBeVisible();
  const rows = page.getByTestId("sku-row");
  await expect(rows).toHaveCount(9);
  const firstPriceBefore = await page.getByLabel("第 1 列售價").inputValue();

  // 新增顏色值 → 矩陣展開為 12 列，既有第 1 列售價保留不變
  const colorInput = page.getByTestId("dimension-value-input-0");
  await colorInput.fill("奶茶色");
  await colorInput.press("Enter");
  await expect(rows).toHaveCount(12);
  await expect(page.getByLabel("第 1 列售價")).toHaveValue(firstPriceBefore);
  await expect(page.getByTestId("matrix-summary")).toContainText("SKU 總數 12");

  // 重複值被擋下
  await colorInput.fill("奶茶色");
  await colorInput.press("Enter");
  await expect(page.getByText("規格值「奶茶色」已存在，不可重複")).toBeVisible();
  await expect(rows).toHaveCount(12);

  // 批次填價套用到全部
  await page.getByTestId("batch-price").fill("520");
  await page.getByRole("button", { name: "套用到全部" }).click();
  await expect(page.getByLabel("第 1 列售價")).toHaveValue("520");
  await expect(page.getByLabel("第 12 列售價")).toHaveValue("520");
  await expect(page.getByTestId("matrix-summary")).toContainText("NT$ 520");

  // 儲存成功 → toast + 回列表且價格區間反映 520
  await page.getByTestId("save-product").click();
  await expect(page.getByText("商品已儲存")).toBeVisible();
  await expect(page).toHaveURL(/\/products$/);
  const teeRow = page.getByTestId("product-row").filter({ hasText: "有機棉素色 T 恤" });
  await expect(teeRow).toContainText("NT$ 520");

  // 唯讀角色：可進編輯頁檢視，但欄位與儲存按鈕停用
  await teeRow.getByRole("link", { name: "有機棉素色 T 恤" }).click();
  await expect(page.getByTestId("sku-row")).toHaveCount(12);
  await page.getByTestId("role-switch").selectOption("readonly");
  await expect(page.getByText("唯讀模式")).toBeVisible();
  await expect(page.getByTestId("save-product")).toBeDisabled();
  await expect(page.getByLabel("第 1 列售價")).toBeDisabled();
  await expect(page.getByLabel("商品名稱 *")).toBeDisabled();

  // 倉管角色：商品入口消失，直接打網址被導向揀貨台
  await page.getByTestId("role-switch").selectOption("warehouse");
  await expect(page).toHaveURL(/\/picking/);
  await expect(page.getByRole("link", { name: /商品管理/ })).toHaveCount(0);
});

/**
 * 回歸測試：結構損壞的本機草稿（SKU 列缺 values）還原時不可 crash。
 * 草稿由 watch callback DeepPartial 寫入時曾缺未註冊欄位，
 * SkuMatrixTable 讀 sku.values.length 直接爆掉。
 */
test("損壞草稿（SKU 缺 values）還原不 crash", async ({ page }) => {
  await page.goto("/products/prod-tee");
  await expect(page.getByTestId("sku-row")).toHaveCount(9);

  await page.evaluate(() => {
    const draft = {
      savedAt: new Date().toISOString(),
      values: {
        name: "有機棉素色 T 恤（草稿）",
        category: "服飾",
        brand: "Commerce Basics",
        description: "",
        status: "active",
        imageName: "tee-main.jpg",
        dimensions: [
          { name: "顏色", values: ["黑色", "白色", "霧藍色"] },
          { name: "尺寸", values: ["S", "M", "L"] },
        ],
        // 故意缺 values，只留 key（損壞草稿形狀）
        skus: [
          { key: "黑色\u001fS", code: "TEE-BLK-S", price: 555, stock: 12, enabled: true },
          { key: "黑色\u001fM", code: "TEE-BLK-M", price: 555, stock: 9, enabled: true },
        ],
      },
    };
    window.localStorage.setItem("commerceops:product-draft:prod-tee", JSON.stringify(draft));
  });

  await page.reload();
  await page.getByRole("button", { name: "還原草稿" }).click();

  // 不 crash、矩陣列正常渲染且規格組合由 key 修復
  await expect(page.getByTestId("sku-row")).toHaveCount(2);
  await expect(page.getByText("黑色 / S")).toBeVisible();
  await expect(page.getByLabel("第 1 列售價")).toHaveValue("555");
});

test("草稿自動保存：修改商品名稱 → 寫入 localStorage → 重整後可還原", async ({ page }) => {
  await page.goto("/products/prod-tee");
  await expect(page.getByRole("heading", { name: "編輯商品" })).toBeVisible();
  await expect(page.getByTestId("sku-row")).toHaveCount(9);

  const nameInput = page.getByLabel("商品名稱 *");
  await expect(nameInput).toHaveValue("有機棉素色 T 恤");

  const nextName = "有機棉素色 T 恤（自動草稿測試）";
  await nameInput.fill(nextName);

  await expect
    .poll(async () => {
      return page.evaluate(() => {
        const raw = window.localStorage.getItem("commerceops:product-draft:prod-tee");
        if (!raw) return null;
        try {
          const parsed = JSON.parse(raw) as { values?: { name?: string } };
          return parsed.values?.name ?? null;
        } catch {
          return null;
        }
      });
    })
    .toBe(nextName);

  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  const restoreBtn = page.getByRole("button", { name: "還原草稿" });
  await expect(restoreBtn).toBeVisible();
  await restoreBtn.click();

  await expect(page.getByLabel("商品名稱 *")).toHaveValue(nextName);
});
