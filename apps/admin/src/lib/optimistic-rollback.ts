import type { Order, OrderItem } from "@commerceops/api-client";

export interface OptimisticOrderChange {
  original: Order;
  optimistic: Order;
}

const ORDER_SCALAR_FIELDS = {
  id: true,
  code: true,
  customer: true,
  phone: true,
  channel: true,
  status: true,
  total: true,
  createdAt: true,
  inventoryLocked: true,
  warehouse: true,
} as const satisfies Record<Exclude<keyof Order, "items">, true>;

const ORDER_SCALAR_KEYS = Object.keys(ORDER_SCALAR_FIELDS) as Array<
  keyof typeof ORDER_SCALAR_FIELDS
>;

const ORDER_ITEM_FIELDS = {
  sku: true,
  name: true,
  qty: true,
  price: true,
  location: true,
  stock: true,
} as const satisfies Record<keyof OrderItem, true>;

const ORDER_ITEM_KEYS = Object.keys(ORDER_ITEM_FIELDS) as Array<keyof typeof ORDER_ITEM_FIELDS>;

function areOrderItemsEqual(a: OrderItem, b: OrderItem): boolean {
  if (a === b) return true;
  for (const key of ORDER_ITEM_KEYS) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

/**
 * 比較兩筆 `Order` 是否在物件參考或所有欄位值（含 `items` 各元素與順序）上完全一致。
 * 不使用 `JSON.stringify`，避免因物件屬性順序不同造成誤判。
 */
export function areOrdersEqual(a: Order, b: Order): boolean {
  if (a === b) return true;
  for (const key of ORDER_SCALAR_KEYS) {
    if (a[key] !== b[key]) return false;
  }
  if (a.items === b.items) return true;
  if (a.items.length !== b.items.length) return false;
  for (let i = 0; i < a.items.length; i++) {
    if (!areOrderItemsEqual(a.items[i]!, b.items[i]!)) {
      return false;
    }
  }
  return true;
}

/**
 * 比對樂觀更新前後的訂單陣列，收集所有被改動的訂單。
 *
 * 前提：`optimistic` 函式（如 `optimisticLockInventory`、`optimisticShipOrder`）
 * 透過不可變更新（`map`）只為被改動的訂單建立新物件，未改動的訂單維持原物件參考，
 * 因此以 `!==` 即可精確辨識這次 mutation 影響到的訂單集合。
 */
export function collectOptimisticChanges(
  before: Order[],
  after: Order[],
): Map<string, OptimisticOrderChange> {
  const changes = new Map<string, OptimisticOrderChange>();
  if (before === after) return changes;

  const beforeById = new Map<string, Order>();
  for (const order of before) {
    beforeById.set(order.id, order);
  }

  for (const afterOrder of after) {
    const original = beforeById.get(afterOrder.id);
    if (original && original !== afterOrder) {
      changes.set(afterOrder.id, { original, optimistic: afterOrder });
    }
  }

  return changes;
}

/**
 * 局部還原樂觀更新：只還原 `changes` 中受影響的訂單，保留快取內其他訂單（包含進行中新增的）與原本順序。
 *
 * 衝突判斷依據與邊界：
 * - `Order` 型別目前沒有 `version` 或 `updatedAt` 欄位。
 * - React Query 的 `setQueryData` 預設啟用 `structuralSharing`（`replaceEqualDeep`），寫入當下與
 *   其他即時事件插到陣列頭部造成索引位移時都會重建物件參考，因此不能只靠 `===` 參考比對。
 * - 改採「參考相同，或所有欄位值（含 `items`）與本次寫入的 `change.optimistic` 完全一致」才換回 `original`；
 *   若內容已不同（例如進行中 refetch 帶回伺服器最新值），代表該筆資料比樂觀值新，保留 `current` 不覆蓋。
 * - 邊界：若並發寫入的新值恰好在所有欄位上都與樂觀值完全相同，值比對無法區分、仍會先還原為 `original`，
 *   後續由 `onSettled` 觸發的 `invalidateQueries` 重新向伺服器校正。
 * - 若 `current` 裡找不到該 `id`，略過；若沒有任何需要還原的項目，回傳原陣列參考 `current`。
 */
export function restoreOptimisticChanges(
  current: Order[],
  changes: ReadonlyMap<string, OptimisticOrderChange>,
): Order[] {
  if (changes.size === 0) return current;

  let restored = false;
  const next = current.map((order) => {
    const change = changes.get(order.id);
    if (!change || !areOrdersEqual(order, change.optimistic)) {
      return order;
    }
    restored = true;
    return change.original;
  });

  return restored ? next : current;
}
