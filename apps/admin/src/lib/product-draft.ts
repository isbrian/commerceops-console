import { skuCombinationKey, type ProductSku } from "@commerceops/api-client";
import { PRODUCT_CATEGORIES, type ProductFormValues } from "@/lib/product-schema";
import { expandMatrix } from "@/lib/sku-matrix";

/**
 * 草稿結構正規化：localStorage 草稿是外部輸入（舊版本、寫入中斷、
 * watch callback 的 DeepPartial 都可能缺欄位），還原前必須先修復結構，
 * 否則缺 values 的 SKU 列會讓矩陣表格直接 crash。
 * 注意不能用 productFormSchema 驗證草稿——編輯中途的草稿本來就可能
 * 不合法（空維度名、價格 0），那是使用者未完成的工作，不能整份丟棄。
 * 這裡只修結構：缺 values 的列由 key 拆回，缺 key 的列由 values 組回，
 * 兩者皆缺的列丟棄；skus 整段缺失時依維度重新展開。
 */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function asNumber(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function normalizeSku(raw: unknown): ProductSku | null {
  if (!isRecord(raw)) return null;
  const values = Array.isArray(raw.values)
    ? raw.values.filter((v): v is string => typeof v === "string")
    : null;
  const key = typeof raw.key === "string" ? raw.key : null;
  if (!values && key === null) return null;
  const resolvedValues = values ?? (key === "" ? [] : key!.split("\u001f"));
  return {
    key: key ?? skuCombinationKey(resolvedValues),
    values: resolvedValues,
    code: asString(raw.code),
    price: asNumber(raw.price),
    stock: asNumber(raw.stock),
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
  };
}

export function normalizeProductFormValues(input: unknown): ProductFormValues | null {
  if (!isRecord(input)) return null;

  const dimensions = (Array.isArray(input.dimensions) ? input.dimensions : [])
    .filter(isRecord)
    .map((dim) => ({
      name: asString(dim.name),
      // 去重規格值：重複值會展開出相同 key 的 SKU 列（React key 警告）
      values: Array.isArray(dim.values)
        ? [...new Set(dim.values.filter((v): v is string => typeof v === "string"))]
        : [],
    }));

  const rawSkus = Array.isArray(input.skus) ? input.skus : null;
  const seenKeys = new Set<string>();
  const normalizedSkus = rawSkus
    ? rawSkus
        .map(normalizeSku)
        .filter((s): s is ProductSku => s !== null)
        .filter((s) => {
          // 同 key 只留第一列：重複 key 會造成 React key 警告與勾選狀態混亂
          if (seenKeys.has(s.key)) return false;
          seenKeys.add(s.key);
          return true;
        })
    : [];
  // skus 缺失或整段損壞時，依維度重新展開，避免還原出空矩陣或 crash
  const skus =
    normalizedSkus.length > 0
      ? normalizedSkus
      : expandMatrix(dimensions, [], { codePrefix: "NEW" });

  return {
    name: asString(input.name),
    category: asString(input.category, PRODUCT_CATEGORIES[0]!),
    brand: asString(input.brand),
    description: asString(input.description),
    status: input.status === "active" ? "active" : "inactive",
    imageName: asString(input.imageName),
    dimensions,
    skus,
  };
}
