import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  getLowStockSkus,
  type LowStockSku,
  type Order,
} from "@commerceops/api-client";

export const CHANNELS: readonly Order["channel"][] = ["官網", "蝦皮", "momo", "LINE 商店"];

export interface DailySalesPoint {
  /** 本地時區日期鍵（YYYY-MM-DD） */
  dateKey: string;
  /** X 軸與 tooltip 顯示日期（M/D） */
  label: string;
  revenue: number;
  count: number;
}

export interface ChannelSales {
  channel: Order["channel"];
  revenue: number;
  count: number;
}

export interface NiceScale {
  max: number;
  ticks: number[];
}

function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * 依本地時區日期邊界聚合截至昨天的近 `days` 天（不含 `now` 當日）每日營收與訂單數。
 * 已取消（cancelled）訂單不計入。
 */
export function dailySales(orders: Order[], days = 14, now: Date = new Date()): DailySalesPoint[] {
  if (days <= 0) return [];
  const points: DailySalesPoint[] = [];
  const byKey = new Map<string, DailySalesPoint>();

  for (let i = days; i >= 1; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const dateKey = localDateKey(d);
    const point: DailySalesPoint = {
      dateKey,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      revenue: 0,
      count: 0,
    };
    points.push(point);
    byKey.set(dateKey, point);
  }

  for (const o of orders) {
    if (o.status === "cancelled") continue;
    const key = localDateKey(new Date(o.createdAt));
    const bucket = byKey.get(key);
    if (bucket) {
      bucket.revenue += o.total;
      bucket.count += 1;
    }
  }

  return points;
}

/**
 * 依 4 個固定通路聚合營收與訂單數；即使某通路為 0 仍會出現在結果中。
 * 已取消（cancelled）訂單不計入。
 */
export function salesByChannel(orders: Order[]): ChannelSales[] {
  const map = new Map<Order["channel"], ChannelSales>(
    CHANNELS.map((channel) => [channel, { channel, revenue: 0, count: 0 }]),
  );

  for (const o of orders) {
    if (o.status === "cancelled") continue;
    const entry = map.get(o.channel);
    if (entry) {
      entry.revenue += o.total;
      entry.count += 1;
    }
  }

  return CHANNELS.map((ch) => map.get(ch)!);
}

/**
 * 低庫存 SKU 清單（與 computeKpis 共用 packages/api-client 的庫存快照 helper）。
 */
export function lowStockSkus(
  orders: Order[],
  threshold = DEFAULT_LOW_STOCK_THRESHOLD,
): LowStockSku[] {
  return getLowStockSkus(orders, threshold);
}

/**
 * 產生 nice number（1、2、5 的 10 次方倍數）刻度，供 Y/X 軸與格線對齊。
 * `unit` 為刻度基準單位（例如營收以「萬」為單位時傳入 10_000）。
 * 預設 `maxIntervals = 4`（產生 3–5 條刻度）。
 */
export function niceTicks(maxValue: number, unit = 1, maxIntervals = 4): NiceScale {
  const safeMaxIntervals = Math.max(1, Math.floor(maxIntervals));
  if (maxValue <= 0) {
    const count = Math.min(3, safeMaxIntervals);
    const ticks: number[] = [];
    for (let i = 0; i <= count; i++) {
      ticks.push(Math.round(i * unit));
    }
    return {
      max: ticks[ticks.length - 1]!,
      ticks,
    };
  }

  const scaledMax = maxValue / unit;
  const roughStep = scaledMax / safeMaxIntervals;
  const exponent = Math.floor(Math.log10(roughStep));
  const magnitude = Math.pow(10, exponent);
  const fraction = roughStep / magnitude;

  let niceFraction: number;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;

  const stepInUnits = niceFraction * magnitude;
  const minIntervals = Math.min(2, safeMaxIntervals);
  const intervals = Math.max(minIntervals, Math.ceil(scaledMax / stepInUnits));
  const step = stepInUnits * unit;
  const ticks: number[] = [];
  for (let i = 0; i <= intervals; i++) {
    ticks.push(Math.round(i * step));
  }

  return {
    max: ticks[ticks.length - 1]!,
    ticks,
  };
}

/** 保守估算單一刻度標籤所需寬度（px）：每字元 7px + 標籤間距 12px。 */
export function estimateTickLabelWidth(label: string): number {
  return label.length * 7 + 12;
}

/** 將金額格式化為「萬」數值（不含「萬」字，供標題已標單位的座標軸使用）。 */
export function formatWanNumber(value: number): string {
  if (value === 0) return "0";
  const rounded = Number((value / 10_000).toFixed(1));
  return rounded.toLocaleString("zh-TW");
}

/**
 * 依實際繪圖寬度決定刻度數量，回傳 1／2／5 nice number 刻度，
 * 確保相鄰刻度間距大於估算的標籤寬度（至少保留 2 個刻度：0 與最大值）。
 */
export function niceTicksForWidth(
  maxValue: number,
  plotWidth: number,
  options: {
    unit?: number;
    formatTick?: (tick: number) => string;
  } = {},
): NiceScale {
  const unit = options.unit ?? 1;
  const formatTick =
    options.formatTick ??
    ((tick: number) => (unit === 10_000 ? formatWanNumber(tick) : tick.toLocaleString("zh-TW")));

  for (let maxIntervals = 4; maxIntervals >= 1; maxIntervals--) {
    const candidate = niceTicks(maxValue, unit, maxIntervals);
    const intervals = candidate.ticks.length - 1;
    if (intervals <= 0) return candidate;
    const spacing = plotWidth / intervals;
    const maxLabelWidth = Math.max(
      ...candidate.ticks.map((t) => estimateTickLabelWidth(formatTick(t))),
    );
    if (spacing > maxLabelWidth || maxIntervals === 1) {
      return candidate;
    }
  }
  return niceTicks(maxValue, unit, 1);
}

/** 將金額格式化為「萬」單位（例如 0 → "0"、50000 → "5 萬"、12500 → "1.3 萬"）。 */
export function formatWan(value: number): string {
  if (value === 0) return "0";
  const wan = value / 10_000;
  const rounded = Number(wan.toFixed(1));
  return `${rounded.toLocaleString("zh-TW")} 萬`;
}

/** 依繪圖區寬度決定 X 軸標籤抽稀間隔，避免窄螢幕標籤重疊。 */
export function xAxisLabelStep(pointCount: number, plotWidth: number, minLabelWidth = 52): number {
  if (pointCount <= 1 || plotWidth <= 0) return 1;
  const maxLabels = Math.max(2, Math.floor(plotWidth / minLabelWidth));
  if (maxLabels >= pointCount) return 1;
  return Math.max(1, Math.ceil((pointCount - 1) / (maxLabels - 1)));
}
