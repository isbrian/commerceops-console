import type { Product, ProductSku } from "@commerceops/api-client";

/**
 * Storefront 規格選擇純函式（可單元測試）。
 * 只 import api-client 的型別（type-only，編譯後消失），
 * 不把 mock DB 實作打進 client bundle。
 *
 * 選擇狀態 = 每個維度目前選的值（與 dimensions 逐一對應）。
 * 可售定義：SKU 啟用且庫存 > 0。停用與缺貨分開判斷，
 * UI 才能給出不同標示（停用組合 / 缺貨），而不是一律「不可選」。
 */

export type Selection = string[];

export type OptionState = "available" | "out-of-stock" | "disabled" | "unavailable";

export function isSellable(sku: ProductSku): boolean {
  return sku.enabled && sku.stock > 0;
}

function valuesMatch(sku: ProductSku, selection: Selection): boolean {
  return selection.every((value, i) => sku.values[i] === value);
}

/** 完整選擇對應的 SKU；組合不存在回傳 null。 */
export function findSku(product: Product, selection: Selection): ProductSku | null {
  return product.skus.find((sku) => valuesMatch(sku, selection)) ?? null;
}

/**
 * 預設選擇：第一個可售組合；全不可售時退到第一個啟用組合，
 * 再退到第一列；無 SKU 時用每個維度的第一個值。
 */
export function defaultSelection(product: Product): Selection {
  const sku =
    product.skus.find(isSellable) ?? product.skus.find((s) => s.enabled) ?? product.skus[0];
  if (sku) return [...sku.values];
  return product.dimensions.map((dim) => dim.values[0] ?? "");
}

/**
 * 某維度某值的狀態：在「其他維度維持目前選擇」前提下，
 * 是否存在對應組合、且可售 / 缺貨 / 停用。
 */
export function optionState(
  product: Product,
  selection: Selection,
  dimensionIndex: number,
  value: string,
): OptionState {
  const candidates = product.skus.filter((sku) =>
    selection.every((selected, i) =>
      i === dimensionIndex ? sku.values[i] === value : sku.values[i] === selected,
    ),
  );
  if (candidates.length === 0) return "unavailable";
  if (candidates.some(isSellable)) return "available";
  if (candidates.some((s) => s.enabled)) return "out-of-stock";
  return "disabled";
}

/** 可售 SKU 的價格區間；無可售回傳 null。 */
export function sellablePriceRange(product: Product): { min: number; max: number } | null {
  const prices = product.skus.filter(isSellable).map((s) => s.price);
  if (prices.length === 0) return null;
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

/** 全部 SKU（含停用）的價格區間，供 JSON-LD AggregateOffer 使用。 */
export function priceRange(product: Product): { min: number; max: number } | null {
  const prices = product.skus.map((s) => s.price).filter((p) => Number.isFinite(p) && p > 0);
  if (prices.length === 0) return null;
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

export function formatTwd(amount: number): string {
  return `NT$ ${amount.toLocaleString("zh-TW")}`;
}
