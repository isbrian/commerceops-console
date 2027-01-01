import { describe, expect, it } from "vitest";
import { computeKpis, type Order } from "@commerceops/api-client";
import {
  CHANNELS,
  dailySales,
  estimateTickLabelWidth,
  formatWan,
  formatWanNumber,
  lowStockSkus,
  niceTicks,
  niceTicksForWidth,
  salesByChannel,
  xAxisLabelStep,
} from "@/lib/analytics";

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "ord-test-1",
    code: "CO260001",
    customer: "測試客戶",
    phone: "09XX-123-456",
    channel: "官網",
    status: "paid",
    total: 1000,
    items: [
      {
        sku: "SKU-1001",
        name: "無線藍牙耳機 Pro",
        qty: 1,
        price: 1000,
        location: "A-01-01",
        stock: 20,
      },
    ],
    createdAt: new Date(2026, 11, 31, 10, 0, 0).toISOString(),
    inventoryLocked: false,
    warehouse: "桃園一倉",
    ...overrides,
  };
}

describe("analytics 純函式：dailySales", () => {
  const fixedNow = new Date(2026, 11, 31, 15, 0, 0); // 本地時間 2026-12-31 15:00:00

  it("沒有訂單時回傳截至昨日的指定天數且每日營收與筆數皆為 0", () => {
    const result = dailySales([], 14, fixedNow);
    expect(result).toHaveLength(14);
    expect(result[0]!.label).toBe("12/17");
    expect(result[13]!.label).toBe("12/30");
    expect(result.every((d) => d.revenue === 0 && d.count === 0)).toBe(true);
  });

  it("跨日邊界：23:59 與隔日 00:01 依本地時區分屬兩天", () => {
    const beforeMidnight = new Date(2026, 11, 29, 23, 59, 0);
    const afterMidnight = new Date(2026, 11, 30, 0, 1, 0);
    const orders = [
      makeOrder({ id: "o-prev", total: 1200, createdAt: beforeMidnight.toISOString() }),
      makeOrder({ id: "o-yesterday", total: 3500, createdAt: afterMidnight.toISOString() }),
    ];

    const result = dailySales(orders, 3, fixedNow);
    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({ label: "12/28", revenue: 0, count: 0 });
    expect(result[1]).toMatchObject({ label: "12/29", revenue: 1200, count: 1 });
    expect(result[2]).toMatchObject({ label: "12/30", revenue: 3500, count: 1 });
  });

  it("取消單不計入營收與訂單數，且超出視窗日期不計入", () => {
    const orders = [
      makeOrder({
        id: "o-ok",
        status: "shipped",
        total: 2000,
        createdAt: new Date(2026, 11, 30, 9, 0, 0).toISOString(),
      }),
      makeOrder({
        id: "o-cancel",
        status: "cancelled",
        total: 9999,
        createdAt: new Date(2026, 11, 30, 10, 0, 0).toISOString(),
      }),
      makeOrder({
        id: "o-old",
        status: "paid",
        total: 5000,
        createdAt: new Date(2026, 11, 10, 10, 0, 0).toISOString(),
      }),
    ];

    const result = dailySales(orders, 14, fixedNow);
    const yesterday = result[result.length - 1]!;
    expect(yesterday.label).toBe("12/30");
    expect(yesterday.count).toBe(1);
    expect(yesterday.revenue).toBe(2000);
    expect(result.reduce((s, d) => s + d.count, 0)).toBe(1);
  });

  it("今天建立的訂單不計入（趨勢圖只統計截至昨日的完整天數）", () => {
    const orders = [
      makeOrder({
        id: "o-yesterday",
        total: 1800,
        createdAt: new Date(2026, 11, 30, 23, 59, 0).toISOString(),
      }),
      makeOrder({
        id: "o-today-early",
        total: 4200,
        createdAt: new Date(2026, 11, 31, 0, 1, 0).toISOString(),
      }),
      makeOrder({
        id: "o-today-now",
        total: 6500,
        createdAt: new Date(2026, 11, 31, 14, 59, 0).toISOString(),
      }),
    ];

    const result = dailySales(orders, 14, fixedNow);
    expect(result.some((d) => d.dateKey === "2026-12-31")).toBe(false);
    expect(result[result.length - 1]).toMatchObject({
      dateKey: "2026-12-30",
      label: "12/30",
      count: 1,
      revenue: 1800,
    });
    expect(result.reduce((s, d) => s + d.count, 0)).toBe(1);
    expect(result.reduce((s, d) => s + d.revenue, 0)).toBe(1800);
  });
});

describe("analytics 純函式：salesByChannel", () => {
  it("沒有訂單時仍回傳全部 4 個通路且皆為 0", () => {
    const result = salesByChannel([]);
    expect(result.map((r) => r.channel)).toEqual([...CHANNELS]);
    expect(result.every((r) => r.revenue === 0 && r.count === 0)).toBe(true);
  });

  it("部分通路為 0 時全部 4 個通路都會出現，且取消單不計", () => {
    const orders = [
      makeOrder({ id: "c1", channel: "官網", status: "paid", total: 1500 }),
      makeOrder({ id: "c2", channel: "官網", status: "shipped", total: 2500 }),
      makeOrder({ id: "c3", channel: "蝦皮", status: "pending", total: 800 }),
      makeOrder({ id: "c4", channel: "momo", status: "cancelled", total: 4200 }),
    ];

    const result = salesByChannel(orders);
    expect(result).toEqual([
      { channel: "官網", revenue: 4000, count: 2 },
      { channel: "蝦皮", revenue: 800, count: 1 },
      { channel: "momo", revenue: 0, count: 0 },
      { channel: "LINE 商店", revenue: 0, count: 0 },
    ]);
  });
});

describe("analytics 純函式：lowStockSkus", () => {
  it("沒有訂單時回傳空陣列", () => {
    expect(lowStockSkus([])).toEqual([]);
  });

  it("threshold 邊界：低於 threshold 才計入（等於不算），且同 SKU 以最新訂單快照為準", () => {
    // 訂單依時間新到舊排序：SKU-A 最新庫存為 8（不低於 8），舊單為 2 不應覆蓋
    const orders = [
      makeOrder({
        id: "ls-1",
        items: [
          { sku: "SKU-A", name: "商品 A", qty: 1, price: 100, location: "A-01-01", stock: 8 },
          { sku: "SKU-B", name: "商品 B", qty: 1, price: 100, location: "A-01-02", stock: 7 },
          { sku: "SKU-C", name: "商品 C", qty: 1, price: 100, location: "A-01-03", stock: 0 },
        ],
      }),
      makeOrder({
        id: "ls-2",
        items: [
          { sku: "SKU-A", name: "商品 A", qty: 1, price: 100, location: "A-01-01", stock: 2 },
          { sku: "SKU-D", name: "商品 D", qty: 1, price: 100, location: "A-01-04", stock: 3 },
        ],
      }),
    ];

    const result = lowStockSkus(orders, 8);
    expect(result.map((r) => [r.sku, r.stock])).toEqual([
      ["SKU-C", 0],
      ["SKU-D", 3],
      ["SKU-B", 7],
    ]);
    // 與 computeKpis 共用同一套低庫存快照邏輯，筆數一致
    expect(computeKpis(orders).lowStockSkus).toBe(result.length);
  });
});

describe("圖表刻度與 X 軸抽稀工具", () => {
  it("niceTicks 以 1/2/5 倍數產生 3–5 條刻度並涵蓋最大值", () => {
    for (const val of [0, 8_000, 32_000, 95_000, 180_000, 1_450_000, 3_200_000]) {
      const scale = niceTicks(val, 10_000);
      expect(scale.ticks.length).toBeGreaterThanOrEqual(3);
      expect(scale.ticks.length).toBeLessThanOrEqual(5);
      expect(scale.ticks[0]).toBe(0);
      expect(scale.max).toBeGreaterThanOrEqual(val);
    }
    expect(niceTicks(95_000, 10_000).ticks).toEqual([0, 50_000, 100_000]);
  });

  it("formatWan、formatWanNumber 與 xAxisLabelStep 符合預期", () => {
    expect(formatWan(0)).toBe("0");
    expect(formatWan(50_000)).toBe("5 萬");
    expect(formatWan(125_000)).toBe("12.5 萬");
    expect(formatWanNumber(0)).toBe("0");
    expect(formatWanNumber(5_000_000)).toBe("500");
    expect(formatWanNumber(20_000_000)).toBe("2,000");
    expect(xAxisLabelStep(14, 728, 52)).toBe(1);
    expect(xAxisLabelStep(14, 260, 52)).toBeGreaterThanOrEqual(3);
  });

  it("niceTicksForWidth 依繪圖寬度調整刻度數，確保刻度間距大於估算的標籤寬度", () => {
    // 390px 手機版通路營收實際繪圖區約 164px、最大值 1,945.3 萬：退回 3 個 nice 刻度（0、1,000、2,000）
    const narrow = niceTicksForWidth(19_453_000, 164, {
      unit: 10_000,
      formatTick: formatWanNumber,
    });
    expect(narrow.ticks).toEqual([0, 10_000_000, 20_000_000]);
    const narrowSpacing = 164 / (narrow.ticks.length - 1);
    const narrowMaxLabelW = Math.max(
      ...narrow.ticks.map((t) => estimateTickLabelWidth(formatWanNumber(t))),
    );
    expect(narrowSpacing).toBeGreaterThan(narrowMaxLabelW);

    // 桌機寬度足夠時保留較細刻度（0、500、1,000、1,500、2,000）
    const wide = niceTicksForWidth(19_453_000, 360, {
      unit: 10_000,
      formatTick: formatWanNumber,
    });
    expect(wide.ticks).toEqual([0, 5_000_000, 10_000_000, 15_000_000, 20_000_000]);
    const wideSpacing = 360 / (wide.ticks.length - 1);
    const wideMaxLabelW = Math.max(
      ...wide.ticks.map((t) => estimateTickLabelWidth(formatWanNumber(t))),
    );
    expect(wideSpacing).toBeGreaterThan(wideMaxLabelW);
  });
});
