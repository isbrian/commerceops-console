import { describe, expect, it } from "vitest";
import { generateOrders, optimisticLockInventory, type Order } from "@commerceops/api-client";
import {
  areOrdersEqual,
  collectOptimisticChanges,
  restoreOptimisticChanges,
  type OptimisticOrderChange,
} from "@/lib/optimistic-rollback";

function pickUnlockedOrder(orders: Order[]): Order {
  const target = orders.find((o) => !o.inventoryLocked);
  expect(target).toBeDefined();
  return target!;
}

describe("optimistic-rollback 純函式", () => {
  it("只改一筆訂單時，只收集該筆變更且還原時只換回該筆", () => {
    const before = generateOrders(50, 42);
    const target = pickUnlockedOrder(before);
    const after = optimisticLockInventory(before, target.id);

    const changes = collectOptimisticChanges(before, after);
    expect(changes.size).toBe(1);
    const change = changes.get(target.id);
    expect(change).toBeDefined();
    expect(change!.original).toBe(target);
    expect(change!.optimistic).toBe(after.find((o) => o.id === target.id));

    const restored = restoreOptimisticChanges(after, changes);
    expect(restored).not.toBe(after);
    expect(restored.find((o) => o.id === target.id)).toBe(target);
    for (const order of before) {
      if (order.id !== target.id) {
        expect(restored.find((o) => o.id === order.id)).toBe(order);
      }
    }
  });

  it("未改動任何訂單時，collectOptimisticChanges 回傳空 Map", () => {
    const before = generateOrders(50, 42);
    expect(collectOptimisticChanges(before, before).size).toBe(0);

    // 即使陣列是新參考，只要元素物件參考皆未變，仍為空 Map
    const shallowCopy = [...before];
    expect(collectOptimisticChanges(before, shallowCopy).size).toBe(0);
  });

  it("還原時保留進行中新增的訂單與原有順序", () => {
    const before = generateOrders(50, 42);
    const target = pickUnlockedOrder(before);
    const after = optimisticLockInventory(before, target.id);
    const changes = collectOptimisticChanges(before, after);

    const liveFirst: Order = { ...before[0]!, id: "ord-live-head", code: "CO900001" };
    const liveLast: Order = { ...before[0]!, id: "ord-live-tail", code: "CO900002" };
    const current = [liveFirst, ...after, liveLast];

    const restored = restoreOptimisticChanges(current, changes);
    expect(restored).toHaveLength(current.length);
    expect(restored.map((o) => o.id)).toEqual(current.map((o) => o.id));
    expect(restored[0]).toBe(liveFirst);
    expect(restored[restored.length - 1]).toBe(liveLast);
    expect(restored.find((o) => o.id === target.id)).toBe(target);
  });

  it("參考不同但欄位值與樂觀值完全相同時（如 structuredClone），仍會還原為原值", () => {
    const before = generateOrders(50, 42);
    const target = pickUnlockedOrder(before);
    const after = optimisticLockInventory(before, target.id);
    const changes = collectOptimisticChanges(before, after);

    const clonedTarget = structuredClone(after.find((o) => o.id === target.id)!);
    const current = after.map((o) => (o.id === target.id ? clonedTarget : o));

    const restored = restoreOptimisticChanges(current, changes);
    expect(restored).not.toBe(current);
    expect(restored.find((o) => o.id === target.id)).toBe(target);
  });

  it("頭部插入新訂單且整份陣列物件被複製後（模擬 structural sharing 位移），目標訂單仍能正確還原", () => {
    const before = generateOrders(50, 42);
    const target = pickUnlockedOrder(before);
    const after = optimisticLockInventory(before, target.id);
    const changes = collectOptimisticChanges(before, after);

    const liveHead: Order = { ...before[0]!, id: "ord-live-head-cloned", code: "CO900009" };
    const current = [liveHead, ...structuredClone(after)];

    const restored = restoreOptimisticChanges(current, changes);
    expect(restored).toHaveLength(current.length);
    expect(restored.map((o) => o.id)).toEqual(current.map((o) => o.id));
    expect(restored[0]).toBe(liveHead);
    expect(restored.find((o) => o.id === target.id)).toBe(target);
  });

  it("同一筆訂單已被換成內容不同的新物件時，保留新值且回傳原陣列參考", () => {
    const before = generateOrders(50, 42);
    const target = pickUnlockedOrder(before);
    const after = optimisticLockInventory(before, target.id);
    const changes = collectOptimisticChanges(before, after);

    const serverRefetched: Order = {
      ...target,
      inventoryLocked: true,
      warehouse: "台中倉",
    };
    const current = after.map((o) => (o.id === target.id ? serverRefetched : o));

    const restored = restoreOptimisticChanges(current, changes);
    expect(restored).toBe(current);
    expect(restored.find((o) => o.id === target.id)).toBe(serverRefetched);
  });

  it("同一筆訂單僅 items 內 stock 不同時，保留 current 且回傳原陣列參考", () => {
    const before = generateOrders(50, 42);
    const target = pickUnlockedOrder(before);
    const after = optimisticLockInventory(before, target.id);
    const changes = collectOptimisticChanges(before, after);
    const optimisticTarget = after.find((o) => o.id === target.id)!;

    const updatedStockOrder: Order = {
      ...optimisticTarget,
      items: optimisticTarget.items.map((it, idx) =>
        idx === 0 ? { ...it, stock: it.stock + 10 } : it,
      ),
    };
    const current = after.map((o) => (o.id === target.id ? updatedStockOrder : o));

    const restored = restoreOptimisticChanges(current, changes);
    expect(restored).toBe(current);
    expect(restored.find((o) => o.id === target.id)).toBe(updatedStockOrder);
  });

  it("current 中找不到該 id 時略過，無其他變更則回傳原陣列參考", () => {
    const before = generateOrders(50, 42);
    const target = pickUnlockedOrder(before);
    const after = optimisticLockInventory(before, target.id);
    const changes = collectOptimisticChanges(before, after);

    const currentWithoutTarget = after.filter((o) => o.id !== target.id);
    const restored = restoreOptimisticChanges(currentWithoutTarget, changes);
    expect(restored).toBe(currentWithoutTarget);
    expect(restored.some((o) => o.id === target.id)).toBe(false);
  });

  it("changes 為空時直接回傳原陣列參考", () => {
    const current = generateOrders(50, 42);
    const emptyChanges = new Map<string, OptimisticOrderChange>();

    const restored = restoreOptimisticChanges(current, emptyChanges);
    expect(restored).toBe(current);
  });

  it("areOrdersEqual：每個純量欄位單獨改值時皆回傳 false", () => {
    const base = generateOrders(10, 42)[0]!;
    const mutatedFields: { [K in Exclude<keyof Order, "items">]: Order[K] } = {
      id: `${base.id}-diff`,
      code: `${base.code}-diff`,
      customer: `${base.customer}-diff`,
      phone: base.phone === "0999-999-999" ? "0988-888-888" : "0999-999-999",
      channel: base.channel === "官網" ? "蝦皮" : "官網",
      status: base.status === "paid" ? "pending" : "paid",
      total: base.total + 1,
      createdAt:
        base.createdAt === "2020-01-01T00:00:00.000Z"
          ? "2021-01-01T00:00:00.000Z"
          : "2020-01-01T00:00:00.000Z",
      inventoryLocked: !base.inventoryLocked,
      warehouse: base.warehouse === "台北倉" ? "台中倉" : "台北倉",
    };

    expect(areOrdersEqual(base, { ...base })).toBe(true);

    for (const [field, nextValue] of Object.entries(mutatedFields) as Array<
      [Exclude<keyof Order, "items">, Order[Exclude<keyof Order, "items">]]
    >) {
      const modified = { ...base, [field]: nextValue };
      expect(areOrdersEqual(base, modified), `欄位 ${field} 改值後應為 false`).toBe(false);
    }
  });
});
