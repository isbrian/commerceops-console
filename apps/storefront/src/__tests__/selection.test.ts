import { describe, expect, it } from "vitest";
import type { Product } from "@commerceops/api-client";
import {
  defaultSelection,
  findSku,
  isSellable,
  optionState,
  sellablePriceRange,
} from "@/lib/selection";

/** 規格選擇邏輯：組合對應、停用/缺貨判斷、預設選第一個可售組合。 */

function fixture(): Product {
  return {
    id: "prod-fixture",
    name: "測試商品",
    category: "服飾",
    brand: "TestBrand",
    description: "fixture",
    status: "active",
    imageName: "fixture.png",
    dimensions: [
      { name: "顏色", values: ["黑色", "白色"] },
      { name: "尺寸", values: ["S", "M"] },
    ],
    skus: [
      {
        key: "黑色\u001fS",
        values: ["黑色", "S"],
        code: "T-BLK-S",
        price: 490,
        stock: 0,
        enabled: true,
      },
      {
        key: "黑色\u001fM",
        values: ["黑色", "M"],
        code: "T-BLK-M",
        price: 510,
        stock: 5,
        enabled: true,
      },
      {
        key: "白色\u001fS",
        values: ["白色", "S"],
        code: "T-WHT-S",
        price: 490,
        stock: 3,
        enabled: false,
      },
      {
        key: "白色\u001fM",
        values: ["白色", "M"],
        code: "T-WHT-M",
        price: 530,
        stock: 0,
        enabled: false,
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

describe("規格選擇邏輯", () => {
  it("findSku 以完整組合對應，不存在的組合回 null", () => {
    const product = fixture();
    expect(findSku(product, ["黑色", "M"])?.code).toBe("T-BLK-M");
    expect(findSku(product, ["黑色", "L"])).toBeNull();
  });

  it("isSellable：啟用且庫存 > 0 才可售", () => {
    const product = fixture();
    expect(product.skus.map(isSellable)).toEqual([false, true, false, false]);
  });

  it("defaultSelection 跳過缺貨，選第一個可售組合", () => {
    expect(defaultSelection(fixture())).toEqual(["黑色", "M"]);
  });

  it("defaultSelection 全不可售時退到第一個啟用組合", () => {
    const product = fixture();
    product.skus = product.skus.map((s) => ({ ...s, stock: 0 }));
    expect(defaultSelection(product)).toEqual(["黑色", "S"]);
  });

  it("optionState 分辨可售 / 缺貨 / 停用 / 無此組合", () => {
    const product = fixture();
    // 目前選 黑色×M：顏色切白色 → 白色×M 停用
    expect(optionState(product, ["黑色", "M"], 0, "白色")).toBe("disabled");
    // 目前選 黑色×M：尺寸切 S → 黑色×S 缺貨
    expect(optionState(product, ["黑色", "M"], 1, "S")).toBe("out-of-stock");
    // 目前選 白色×S：顏色切黑色 → 黑色×S 缺貨；尺寸切 M → 白色×M 停用
    expect(optionState(product, ["白色", "S"], 0, "黑色")).toBe("out-of-stock");
    expect(optionState(product, ["白色", "S"], 1, "M")).toBe("disabled");
    // 可售
    expect(optionState(product, ["黑色", "S"], 1, "M")).toBe("available");
    // 不存在的值
    expect(optionState(product, ["黑色", "M"], 0, "紅色")).toBe("unavailable");
  });

  it("sellablePriceRange 只計可售 SKU", () => {
    expect(sellablePriceRange(fixture())).toEqual({ min: 510, max: 510 });
    const product = fixture();
    product.skus = product.skus.map((s) => ({ ...s, enabled: false }));
    expect(sellablePriceRange(product)).toBeNull();
  });
});
