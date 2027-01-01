import { skuCombinationKey, type ProductDimension, type ProductSku } from "@commerceops/api-client";

/**
 * SKU 規格矩陣純函式（可單元測試）。
 *
 * 核心難點：維度或值增刪時重新展開笛卡兒積，但既有組合的價格/庫存/編碼/啟用
 * 必須保留——做法是以組合 key（values 串接）建立既有列索引，新展開的組合
 * 命中 key 就沿用舊列，未命中才是新列（給預設值與自動編碼），消失的組合自然被丟棄。
 * 若整表重置，使用者改一個顏色值就會丟掉所有已填價格，這是電商後台最常見的表單災難。
 */

export interface ExpandOptions {
  /** 新列預設售價（通常帶入既有列的最低價或商品基本價） */
  defaultPrice?: number;
  defaultStock?: number;
  /** 自動編碼前綴，例如 "TEE"；未給則用 "SKU" */
  codePrefix?: string;
}

/**
 * 維度笛卡兒積：[] 維度 → 一個空組合（單規格商品）；任一維度無值 → 無組合。
 * 防禦：dimensions[].values 是表單未註冊欄位，RHF 轉換中途（field array
 * 增刪、reset、HMR）watch 可能短暫回傳缺 values 的維度物件，
 * 這裡一律以空陣列處理，不讓純函式因外部形狀不完整而 crash。
 */
export function cartesianCombinations(dimensions: ProductDimension[]): string[][] {
  return (dimensions ?? []).reduce<string[][]>(
    (acc, dim) => acc.flatMap((prefix) => (dim?.values ?? []).map((v) => [...prefix, v])),
    [[]],
  );
}

function codePart(value: string): string {
  const ascii = value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (ascii) return ascii;
  // 中文等非 ASCII 值：用字元碼總和產生穩定短碼，避免不同值撞成同一段
  let hash = 0;
  for (const ch of value) hash = (hash * 31 + ch.codePointAt(0)!) % 1296;
  return hash.toString(36).toUpperCase().padStart(2, "0");
}

export function suggestSkuCode(prefix: string, values: string[]): string {
  return [prefix || "SKU", ...(values ?? []).map(codePart)].join("-");
}

/**
 * 依目前維度展開矩陣，保留既有列資料。
 * 新列自動編碼並避開既有編碼（撞碼加 -2、-3…）。
 */
export function expandMatrix(
  dimensions: ProductDimension[],
  existing: ProductSku[],
  options: ExpandOptions = {},
): ProductSku[] {
  const rows = (existing ?? []).filter(Boolean);
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const usedCodes = new Set(
    rows.map((row) => (row.code ?? "").trim().toLowerCase()).filter(Boolean),
  );
  const fallbackPrice =
    options.defaultPrice ??
    (rows.length > 0 ? Math.min(...rows.map((r) => r.price || Infinity)) : 0);
  const defaultPrice = Number.isFinite(fallbackPrice) ? fallbackPrice : 0;

  return cartesianCombinations(dimensions).map((values) => {
    const key = skuCombinationKey(values);
    const kept = byKey.get(key);
    if (kept) return { ...kept, values };
    let code = suggestSkuCode(options.codePrefix ?? "SKU", values);
    if (usedCodes.has(code.toLowerCase())) {
      let n = 2;
      while (usedCodes.has(`${code}-${n}`.toLowerCase())) n++;
      code = `${code}-${n}`;
    }
    usedCodes.add(code.toLowerCase());
    return {
      key,
      values,
      code,
      price: defaultPrice,
      stock: options.defaultStock ?? 0,
      enabled: true,
    };
  });
}

/**
 * 批次填值：selectedKeys 為 null 表示套用到全部，否則只套用到勾選列。
 * 回傳新陣列，不改原列（表單狀態不可變更新的前提）。
 */
export function applyBatchValues(
  rows: ProductSku[],
  patch: { price?: number; stock?: number },
  selectedKeys: ReadonlySet<string> | null,
): ProductSku[] {
  return rows.map((row) => {
    if (selectedKeys && !selectedKeys.has(row.key)) return row;
    return {
      ...row,
      ...(patch.price !== undefined ? { price: patch.price } : {}),
      ...(patch.stock !== undefined ? { stock: patch.stock } : {}),
    };
  });
}

export interface MatrixSummary {
  total: number;
  enabled: number;
  /** 啟用列的總庫存 */
  totalStock: number;
  /** 啟用列價格區間；無啟用列時為 null */
  priceRange: { min: number; max: number } | null;
}

export function summarizeMatrix(rows: ProductSku[]): MatrixSummary {
  const enabledRows = rows.filter((r) => r.enabled);
  const prices = enabledRows.map((r) => r.price).filter((p) => Number.isFinite(p) && p > 0);
  return {
    total: rows.length,
    enabled: enabledRows.length,
    totalStock: enabledRows.reduce((sum, r) => sum + (Number.isFinite(r.stock) ? r.stock : 0), 0),
    priceRange: prices.length > 0 ? { min: Math.min(...prices), max: Math.max(...prices) } : null,
  };
}
