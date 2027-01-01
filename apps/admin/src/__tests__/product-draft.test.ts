import { describe, expect, it } from "vitest";
import { normalizeProductFormValues } from "@/lib/product-draft";

/**
 * 草稿正規化回歸測試：缺 values 的 SKU 列（watch DeepPartial 草稿）
 * 曾讓 SkuMatrixTable 讀 sku.values.length 直接 crash。
 */
describe("normalizeProductFormValues", () => {
  const base = {
    name: "有機棉素色 T 恤",
    category: "服飾",
    brand: "",
    description: "",
    status: "active",
    imageName: "",
    dimensions: [{ name: "顏色", values: ["黑色", "白色"] }],
  };

  it("缺 values 的列由 key 拆回", () => {
    const out = normalizeProductFormValues({
      ...base,
      skus: [{ key: "黑色", code: "TEE-BLK", price: 490, stock: 12, enabled: true }],
    });
    expect(out?.skus[0]?.values).toEqual(["黑色"]);
  });

  it("缺 key 的列由 values 組回", () => {
    const out = normalizeProductFormValues({
      ...base,
      skus: [{ values: ["白色"], code: "TEE-WHT", price: 490, stock: 3, enabled: true }],
    });
    expect(out?.skus[0]?.key).toBe("白色");
  });

  it("values 與 key 皆缺的列丟棄，其餘列保留", () => {
    const out = normalizeProductFormValues({
      ...base,
      skus: [
        { code: "BROKEN", price: 1, stock: 1, enabled: true },
        { key: "黑色", values: ["黑色"], code: "TEE-BLK", price: 490, stock: 12, enabled: true },
      ],
    });
    expect(out?.skus).toHaveLength(1);
    expect(out?.skus[0]?.code).toBe("TEE-BLK");
  });

  it("skus 整段缺失時依維度重新展開", () => {
    const out = normalizeProductFormValues({ ...base });
    expect(out?.skus).toHaveLength(2);
    expect(out?.skus.map((s) => s.values)).toEqual([["黑色"], ["白色"]]);
  });

  it("重複 key 的列與重複規格值去重（避免 React key 警告）", () => {
    const out = normalizeProductFormValues({
      ...base,
      dimensions: [{ name: "顏色", values: ["黑色", "黑色", "白色"] }],
      skus: [
        { key: "黑色", values: ["黑色"], code: "TEE-BLK", price: 490, stock: 12, enabled: true },
        { key: "黑色", values: ["黑色"], code: "TEE-BLK-2", price: 490, stock: 1, enabled: true },
        { values: ["白色"], code: "TEE-WHT", price: 490, stock: 3, enabled: true },
        { values: ["白色"], code: "TEE-WHT-2", price: 490, stock: 1, enabled: true },
      ],
    });
    expect(out?.dimensions[0]?.values).toEqual(["黑色", "白色"]);
    expect(out?.skus.map((s) => s.key)).toEqual(["黑色", "白色"]);
  });

  it("非物件輸入回傳 null（丟棄草稿）", () => {
    expect(normalizeProductFormValues(null)).toBeNull();
    expect(normalizeProductFormValues("broken")).toBeNull();
    expect(normalizeProductFormValues([1, 2])).toBeNull();
  });

  it("編輯中途不合法但結構完整的草稿保留原值", () => {
    const out = normalizeProductFormValues({
      ...base,
      name: "",
      dimensions: [{ name: "", values: [] }],
      skus: [{ key: "", values: [], code: "", price: 0, stock: 0, enabled: true }],
    });
    expect(out?.name).toBe("");
    expect(out?.skus[0]?.price).toBe(0);
    expect(out?.skus[0]?.values).toEqual([]);
  });
});
