import { z } from "zod";

/**
 * 商品表單 schema：Zod 定義同時是表單型別來源（z.infer），
 * 與 packages/api-client 的 Product 型別對齊（儲存時補 id/updatedAt）。
 * 跨列驗證（重複編碼、維度值重複、至少一列啟用）用 superRefine，
 * 錯誤路徑指到具體列/欄位，UI 才能高亮並定位。
 */

export const MAX_DIMENSIONS = 3;

const dimensionSchema = z.object({
  name: z.string().trim().min(1, "維度名稱不可空白").max(20, "維度名稱最多 20 字"),
  values: z.array(z.string().trim().min(1, "規格值不可空白")).min(1, "每個維度至少要有一個值"),
});

const skuSchema = z.object({
  key: z.string(),
  values: z.array(z.string()),
  code: z.string().trim().max(40, "SKU 編碼最多 40 字"),
  price: z
    .number({ error: "請輸入售價" })
    .finite("請輸入售價")
    .gt(0, "售價必須大於 0")
    .max(9_999_999, "售價過大，請確認"),
  stock: z
    .number({ error: "請輸入庫存" })
    .int("庫存必須是整數")
    .min(0, "庫存不可為負數")
    .max(999_999, "庫存過大，請確認"),
  enabled: z.boolean(),
});

export const productFormSchema = z
  .object({
    name: z.string().trim().min(2, "商品名稱至少 2 個字").max(80, "商品名稱最多 80 字"),
    category: z.string().trim().min(1, "請選擇分類"),
    brand: z.string().trim().max(40, "品牌最多 40 字"),
    description: z.string().trim().max(500, "描述最多 500 字"),
    status: z.enum(["active", "inactive"]),
    imageName: z.string(),
    dimensions: z.array(dimensionSchema).max(MAX_DIMENSIONS, `最多 ${MAX_DIMENSIONS} 個規格維度`),
    skus: z.array(skuSchema).min(1, "至少要有一列 SKU（請確認每個維度都有值）"),
  })
  .superRefine((data, ctx) => {
    // 維度名稱不可重複
    const dimNames = new Map<string, number>();
    data.dimensions.forEach((dim, i) => {
      const name = dim.name.trim().toLowerCase();
      if (dimNames.has(name)) {
        ctx.addIssue({
          code: "custom",
          path: ["dimensions", i, "name"],
          message: `維度名稱「${dim.name}」重複`,
        });
      } else {
        dimNames.set(name, i);
      }
      // 同一維度內規格值不可重複
      const seen = new Map<string, number>();
      dim.values.forEach((value, j) => {
        const v = value.trim().toLowerCase();
        if (seen.has(v)) {
          ctx.addIssue({
            code: "custom",
            path: ["dimensions", i, "values"],
            message: `規格值「${value}」重複`,
          });
        } else {
          seen.set(v, j);
        }
      });
    });

    // 至少一列啟用
    if (data.skus.length > 0 && !data.skus.some((s) => s.enabled)) {
      ctx.addIssue({
        code: "custom",
        path: ["skus"],
        message: "至少要啟用一列 SKU，否則商品無法販售",
      });
    }

    // 啟用列編碼不可空、不可重複（停用列不檢查，允許保留舊編碼）
    const codes = new Map<string, number>();
    data.skus.forEach((sku, i) => {
      if (!sku.enabled) return;
      const code = sku.code.trim();
      if (!code) {
        ctx.addIssue({
          code: "custom",
          path: ["skus", i, "code"],
          message: "啟用中的 SKU 編碼不可空白",
        });
        return;
      }
      const normalized = code.toLowerCase();
      if (codes.has(normalized)) {
        ctx.addIssue({
          code: "custom",
          path: ["skus", i, "code"],
          message: `SKU 編碼「${code}」與第 ${codes.get(normalized)! + 1} 列重複`,
        });
      } else {
        codes.set(normalized, i);
      }
    });
  });

export type ProductFormValues = z.infer<typeof productFormSchema>;

export const PRODUCT_CATEGORIES = ["服飾", "3C 電子", "生活用品", "運動戶外", "食品", "其他"];
