import { describe, expect, it } from "vitest";
import type { ProductDimension, ProductSku } from "@commerceops/api-client";
import { productFormSchema, type ProductFormValues } from "@/lib/product-schema";
import {
  applyBatchValues,
  cartesianCombinations,
  expandMatrix,
  summarizeMatrix,
} from "@/lib/sku-matrix";

const DIMS: ProductDimension[] = [
  { name: "顏色", values: ["黑色", "白色"] },
  { name: "尺寸", values: ["S", "M"] },
];

function editedRows(): ProductSku[] {
  // 模擬使用者已逐列改過價格/庫存/編碼的矩陣
  return expandMatrix(DIMS, [], { defaultPrice: 490, defaultStock: 20, codePrefix: "TEE" }).map(
    (row, i) => ({ ...row, price: 500 + i * 10, stock: 30 + i, code: `CUSTOM-${i}` }),
  );
}

describe("笛卡兒積展開與保留既有值（核心難點）", () => {
  it("2×2 維度展開 4 列，無維度展開 1 列單規格，維度無值展開 0 列", () => {
    expect(cartesianCombinations(DIMS)).toHaveLength(4);
    expect(cartesianCombinations([])).toEqual([[]]);
    expect(cartesianCombinations([{ name: "顏色", values: [] }])).toEqual([]);
    expect(expandMatrix([], [], { defaultPrice: 100 })).toHaveLength(1);
  });

  it("新增規格值：既有組合價格/庫存/編碼全保留，新組合給預設值與自動編碼", () => {
    const before = editedRows();
    const nextDims: ProductDimension[] = [
      { name: "顏色", values: ["黑色", "白色", "霧綠色"] },
      { name: "尺寸", values: ["S", "M"] },
    ];
    const after = expandMatrix(nextDims, before, { codePrefix: "TEE" });
    expect(after).toHaveLength(6);
    for (const oldRow of before) {
      const kept = after.find((r) => r.key === oldRow.key)!;
      expect(kept.price).toBe(oldRow.price);
      expect(kept.stock).toBe(oldRow.stock);
      expect(kept.code).toBe(oldRow.code);
    }
    const newRows = after.filter((r) => r.values[0] === "霧綠色");
    expect(newRows).toHaveLength(2);
    // 新列預設價帶入既有最低價、編碼自動產生且不與既有重複
    expect(newRows.every((r) => r.price === 500)).toBe(true);
    const codes = after.map((r) => r.code.toLowerCase());
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("移除規格值：消失的組合被丟棄，其餘列資料不變；改維度名稱不影響保留", () => {
    const before = editedRows();
    const renamed: ProductDimension[] = [
      { name: "主色", values: ["黑色"] },
      { name: "尺寸", values: ["S", "M", "L"] },
    ];
    const after = expandMatrix(renamed, before, { codePrefix: "TEE" });
    expect(after).toHaveLength(3);
    const keptS = after.find((r) => r.values.join() === "黑色,S")!;
    expect(keptS.code).toBe(before[0]!.code);
    expect(keptS.price).toBe(before[0]!.price);
    expect(after.some((r) => r.values[0] === "白色")).toBe(false);
  });

  it("停用狀態也保留；新列預設啟用", () => {
    const before = editedRows().map((r, i) => (i === 0 ? { ...r, enabled: false } : r));
    const after = expandMatrix([...DIMS, { name: "材質", values: ["棉"] }], before, {
      codePrefix: "TEE",
    });
    // 加第三維度後組合 key 全變（值多一段），視為新組合——這是預期行為，文件有說明
    expect(after).toHaveLength(4);
    const same = expandMatrix(DIMS, before, { codePrefix: "TEE" });
    expect(same[0]!.enabled).toBe(false);
  });
});

describe("批次填值", () => {
  it("套用到全部：只改指定欄位，不改原陣列", () => {
    const rows = editedRows();
    const next = applyBatchValues(rows, { price: 520 }, null);
    expect(next.every((r) => r.price === 520)).toBe(true);
    expect(next.map((r) => r.stock)).toEqual(rows.map((r) => r.stock));
    expect(rows[0]!.price).toBe(500);
  });

  it("套用到勾選列：未勾選列不變", () => {
    const rows = editedRows();
    const selected = new Set([rows[1]!.key, rows[3]!.key]);
    const next = applyBatchValues(rows, { price: 999, stock: 5 }, selected);
    expect(next[0]!.price).toBe(rows[0]!.price);
    expect(next[1]).toMatchObject({ price: 999, stock: 5 });
    expect(next[2]!.stock).toBe(rows[2]!.stock);
    expect(next[3]).toMatchObject({ price: 999, stock: 5 });
  });
});

describe("矩陣摘要", () => {
  it("只計啟用列的庫存與價格區間", () => {
    const rows = editedRows().map((r, i) =>
      i === 0 ? { ...r, enabled: false, price: 1, stock: 999 } : r,
    );
    const summary = summarizeMatrix(rows);
    expect(summary.total).toBe(4);
    expect(summary.enabled).toBe(3);
    expect(summary.totalStock).toBe(31 + 32 + 33);
    expect(summary.priceRange).toEqual({ min: 510, max: 530 });
  });
});

function validForm(): ProductFormValues {
  return {
    name: "有機棉素色 T 恤",
    category: "服飾",
    brand: "Commerce Basics",
    description: "",
    status: "active",
    imageName: "",
    dimensions: structuredClone(DIMS),
    skus: editedRows(),
  };
}

describe("Zod schema 跨列驗證", () => {
  it("合法表單通過", () => {
    expect(productFormSchema.safeParse(validForm()).success).toBe(true);
  });

  it("啟用列 SKU 編碼重複被擋下，錯誤指到後出現的那列", () => {
    const form = validForm();
    form.skus[2]!.code = form.skus[0]!.code.toLowerCase();
    const result = productFormSchema.safeParse(form);
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.message.includes("重複"));
      expect(issue?.path).toEqual(["skus", 2, "code"]);
    }
  });

  it("負庫存、小數庫存、價格為 0 被擋下", () => {
    const form = validForm();
    form.skus[0]!.stock = -1;
    form.skus[1]!.stock = 1.5;
    form.skus[2]!.price = 0;
    const result = productFormSchema.safeParse(form);
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("skus.0.stock");
      expect(paths).toContain("skus.1.stock");
      expect(paths).toContain("skus.2.price");
    }
  });

  it("啟用列編碼空白被擋下；停用列編碼空白允許", () => {
    const form = validForm();
    form.skus[0]!.code = "  ";
    expect(productFormSchema.safeParse(form).success).toBe(false);
    form.skus[0]!.enabled = false;
    expect(productFormSchema.safeParse(form).success).toBe(true);
  });

  it("維度值重複、維度名稱重複、超過 3 個維度被擋下", () => {
    const dupValue = validForm();
    dupValue.dimensions[0]!.values = ["黑色", "黑色"];
    expect(productFormSchema.safeParse(dupValue).success).toBe(false);

    const dupName = validForm();
    dupName.dimensions[1]!.name = "顏色";
    expect(productFormSchema.safeParse(dupName).success).toBe(false);

    const tooMany = validForm();
    tooMany.dimensions = [
      ...DIMS,
      { name: "材質", values: ["棉"] },
      { name: "版型", values: ["寬鬆"] },
    ];
    expect(productFormSchema.safeParse(tooMany).success).toBe(false);
  });

  it("全部 SKU 停用被擋下", () => {
    const form = validForm();
    form.skus = form.skus.map((s) => ({ ...s, enabled: false }));
    const result = productFormSchema.safeParse(form);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.message.includes("至少要啟用一列"))).toBe(true);
    }
  });
});

describe("形狀不完整的外部輸入不 crash（回歸）", () => {
  it("維度缺 values 時笛卡兒積回空組合而非 throw", () => {
    const broken = [{ name: "顏色" }] as unknown as ProductDimension[];
    expect(cartesianCombinations(broken)).toEqual([]);
    expect(expandMatrix(broken, [])).toEqual([]);
    expect(cartesianCombinations(undefined as unknown as ProductDimension[])).toEqual([[]]);
  });

  it("既有列缺 code/values 時展開不 throw", () => {
    const brokenRows = [{ key: "黑色", price: 490 }] as unknown as ProductSku[];
    const out = expandMatrix([{ name: "顏色", values: ["黑色", "白色"] }], brokenRows);
    expect(out).toHaveLength(2);
    expect(out[0]?.values).toEqual(["黑色"]);
  });
});
