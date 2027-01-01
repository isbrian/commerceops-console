import { describe, expect, it } from "vitest";
import { productFormSchema, type ProductFormValues } from "@/lib/product-schema";

function makeValidForm(): ProductFormValues {
  return {
    name: "有機棉素色 T 恤",
    category: "服飾",
    brand: "Commerce Basics",
    description: "測試用商品",
    status: "active",
    imageName: "",
    dimensions: [
      { name: "顏色", values: ["黑色", "白色"] },
      { name: "尺寸", values: ["S", "M"] },
    ],
    skus: [
      {
        key: "黑色|S",
        values: ["黑色", "S"],
        code: "TEE-BLK-S",
        price: 590,
        stock: 25,
        enabled: true,
      },
      {
        key: "黑色|M",
        values: ["黑色", "M"],
        code: "TEE-BLK-M",
        price: 590,
        stock: 18,
        enabled: true,
      },
      {
        key: "白色|S",
        values: ["白色", "S"],
        code: "TEE-WHT-S",
        price: 590,
        stock: 12,
        enabled: true,
      },
      {
        key: "白色|M",
        values: ["白色", "M"],
        code: "TEE-WHT-M",
        price: 590,
        stock: 0,
        enabled: true,
      },
    ],
  };
}

function findIssue(form: unknown, dotPath: string) {
  const result = productFormSchema.safeParse(form);
  expect(result.success).toBe(false);
  if (result.success) throw new Error("expected validation failure");
  return result.error.issues.find((i) => i.path.join(".") === dotPath);
}

describe("商品表單 4 項核心驗證（訊息與錯誤路徑守護）", () => {
  describe("1. 售價驗證", () => {
    it("非數字或 NaN 回報「請輸入售價」並指向 skus.0.price", () => {
      const formNaN = makeValidForm();
      formNaN.skus[0]!.price = Number.NaN;
      const issueNaN = findIssue(formNaN, "skus.0.price");
      expect(issueNaN?.message).toBe("請輸入售價");

      const formStr = makeValidForm();
      (formStr.skus[0] as unknown as Record<string, unknown>).price = "abc";
      const issueStr = findIssue(formStr, "skus.0.price");
      expect(issueStr?.message).toBe("請輸入售價");
    });

    it("售價 <= 0 回報「售價必須大於 0」並指向具體列", () => {
      const form = makeValidForm();
      form.skus[1]!.price = 0;
      const issue = findIssue(form, "skus.1.price");
      expect(issue?.message).toBe("售價必須大於 0");
    });

    it("售價超過上限回報「售價過大，請確認」並指向具體列", () => {
      const form = makeValidForm();
      form.skus[2]!.price = 10_000_000;
      const issue = findIssue(form, "skus.2.price");
      expect(issue?.message).toBe("售價過大，請確認");
    });
  });

  describe("2. 庫存驗證", () => {
    it("非數字或 NaN 回報「請輸入庫存」並指向 skus.0.stock", () => {
      const formNaN = makeValidForm();
      formNaN.skus[0]!.stock = Number.NaN;
      const issueNaN = findIssue(formNaN, "skus.0.stock");
      expect(issueNaN?.message).toBe("請輸入庫存");

      const formStr = makeValidForm();
      (formStr.skus[0] as unknown as Record<string, unknown>).stock = "abc";
      const issueStr = findIssue(formStr, "skus.0.stock");
      expect(issueStr?.message).toBe("請輸入庫存");
    });

    it("負庫存回報「庫存不可為負數」並指向具體列", () => {
      const form = makeValidForm();
      form.skus[0]!.stock = -5;
      const issue = findIssue(form, "skus.0.stock");
      expect(issue?.message).toBe("庫存不可為負數");
    });

    it("小數庫存回報「庫存必須是整數」並指向具體列", () => {
      const form = makeValidForm();
      form.skus[1]!.stock = 3.5;
      const issue = findIssue(form, "skus.1.stock");
      expect(issue?.message).toBe("庫存必須是整數");
    });

    it("庫存超過上限回報「庫存過大，請確認」並指向具體列", () => {
      const form = makeValidForm();
      form.skus[2]!.stock = 1_000_000;
      const issue = findIssue(form, "skus.2.stock");
      expect(issue?.message).toBe("庫存過大，請確認");
    });
  });

  describe("3. 重複編碼驗證", () => {
    it("啟用列 SKU 編碼重複（忽略大小寫與前後空白）回報具體訊息並指向後出現列", () => {
      const form = makeValidForm();
      form.skus[2]!.code = " tee-blk-s ";
      const issue = findIssue(form, "skus.2.code");
      expect(issue?.message).toBe("SKU 編碼「tee-blk-s」與第 1 列重複");
    });

    it("啟用列 SKU 編碼空白回報「啟用中的 SKU 編碼不可空白」並指向該列", () => {
      const form = makeValidForm();
      form.skus[0]!.code = "   ";
      const issue = findIssue(form, "skus.0.code");
      expect(issue?.message).toBe("啟用中的 SKU 編碼不可空白");
    });
  });

  describe("4. 維度值重複驗證", () => {
    it("同一維度內規格值重複（忽略大小寫與前後空白）回報具體訊息並指向 dimensions.i.values", () => {
      const form = makeValidForm();
      form.dimensions[0]!.values = ["黑色", " 黑色 "];
      const issue = findIssue(form, "dimensions.0.values");
      expect(issue?.message).toBe("規格值「黑色」重複");
    });

    it("維度名稱重複回報具體訊息並指向 dimensions.1.name", () => {
      const form = makeValidForm();
      form.dimensions[1]!.name = "顏色";
      const issue = findIssue(form, "dimensions.1.name");
      expect(issue?.message).toBe("維度名稱「顏色」重複");
    });
  });
});
