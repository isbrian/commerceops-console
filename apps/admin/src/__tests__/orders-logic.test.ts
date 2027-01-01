import { describe, expect, it } from "vitest";
import {
  applyOrderEvent,
  computeKpis,
  filterOrders,
  generateOrders,
  optimisticLockInventory,
  optimisticShipOrder,
  type Order,
} from "@commerceops/api-client";

const orders = generateOrders(200, 42);

describe("合成資料與篩選邏輯", () => {
  it("generateOrders 產生指定筆數且可重現（deterministic）", () => {
    expect(orders).toHaveLength(200);
    expect(generateOrders(200, 42)[0]!.code).toBe(orders[0]!.code);
  });

  it("依狀態篩選", () => {
    const shipped = filterOrders(orders, { status: "shipped", keyword: "" });
    expect(shipped.length).toBeGreaterThan(0);
    expect(shipped.every((o) => o.status === "shipped")).toBe(true);
  });

  it("依關鍵字篩選訂單編號", () => {
    const target = orders[0]!;
    const result = filterOrders(orders, { status: "all", keyword: target.code });
    expect(result.map((o) => o.id)).toContain(target.id);
  });

  it("狀態＋關鍵字複合篩選", () => {
    const result = filterOrders(orders, { status: "paid", keyword: "不存在的關鍵字xyz" });
    expect(result).toHaveLength(0);
  });

  it("mock 電話格式為 09XX-ddd-ddd 且支援部分數字與含連字號搜尋", () => {
    expect(orders.every((o) => /^09XX-\d{3}-\d{3}$/.test(o.phone))).toBe(true);
    const target = orders[0]!;
    const [, mid, tail] = target.phone.split("-");
    expect(filterOrders(orders, { status: "all", keyword: mid! }).map((o) => o.id)).toContain(
      target.id,
    );
    expect(
      filterOrders(orders, { status: "all", keyword: `${mid}-${tail}` }).map((o) => o.id),
    ).toContain(target.id);
    expect(filterOrders(orders, { status: "all", keyword: "09XX" }).length).toBe(orders.length);
  });
});

describe("即時事件寫入快取（去重）", () => {
  const newOrder: Order = { ...orders[0]!, id: "ord-live-test", code: "CO999999" };
  const event = {
    eventId: "evt-1",
    seq: 1,
    type: "order.created" as const,
    order: newOrder,
    at: new Date().toISOString(),
  };

  it("新事件插入列表最前面", () => {
    const next = applyOrderEvent(orders, event);
    expect(next).toHaveLength(orders.length + 1);
    expect(next[0]!.id).toBe("ord-live-test");
  });

  it("重複事件（重連補送）不重複插入，回傳原陣列", () => {
    const once = applyOrderEvent(orders, event);
    const twice = applyOrderEvent(once, event);
    expect(twice).toBe(once);
    expect(twice.filter((o) => o.id === "ord-live-test")).toHaveLength(1);
  });
});

describe("樂觀更新純函式", () => {
  it("optimisticLockInventory 標記鎖定並扣減庫存，不改原陣列", () => {
    const target = orders.find((o) => !o.inventoryLocked)!;
    const next = optimisticLockInventory(orders, target.id);
    const updated = next.find((o) => o.id === target.id)!;
    expect(updated.inventoryLocked).toBe(true);
    expect(updated.items[0]!.stock).toBe(
      Math.max(0, target.items[0]!.stock - target.items[0]!.qty),
    );
    // 原陣列未被修改（局部還原以物件參考比對找出改動訂單的前提）
    expect(orders.find((o) => o.id === target.id)!.inventoryLocked).toBe(false);
  });

  it("optimisticShipOrder 流轉為已出貨，待出貨 KPI 隨之減少", () => {
    const before = computeKpis(orders);
    const target = orders.find((o) => o.status === "paid")!;
    const after = computeKpis(optimisticShipOrder(orders, target.id));
    expect(after.pendingShipment).toBe(before.pendingShipment - 1);
  });
});
