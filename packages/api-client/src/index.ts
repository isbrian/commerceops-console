/**
 * @commerceops/api-client
 *
 * 型別化 API 層 + mock 實作。所有資料皆為合成資料（seeded RNG 產生），
 * 不連任何真實後端。介面刻意比照真實 REST client 與 WebSocket client 設計：
 * 之後換成真實後端時，只需替換實作，呼叫端（React Query hooks）不需改。
 */

export type OrderStatus = "pending" | "paid" | "picking" | "shipped" | "cancelled";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "待付款",
  paid: "已付款",
  picking: "揀貨中",
  shipped: "已出貨",
  cancelled: "已取消",
};

export interface OrderItem {
  sku: string;
  name: string;
  qty: number;
  price: number;
  /** 倉庫儲位，例如 A-03-12 */
  location: string;
  /** 目前可用庫存（mock） */
  stock: number;
}

export interface Order {
  id: string;
  code: string;
  customer: string;
  phone: string;
  channel: "官網" | "蝦皮" | "momo" | "LINE 商店";
  status: OrderStatus;
  total: number;
  items: OrderItem[];
  createdAt: string; // ISO string
  inventoryLocked: boolean;
  warehouse: string;
}

export interface OrderFilters {
  status: OrderStatus | "all";
  keyword: string;
}

export interface Kpis {
  todayOrders: number;
  pendingShipment: number;
  lowStockSkus: number;
  todayRevenue: number;
  totalOrders: number;
}

export interface LowStockSku {
  sku: string;
  name: string;
  stock: number;
}

export const DEFAULT_LOW_STOCK_THRESHOLD = 8;

/* ------------------------------------------------------------------ */
/* 商品與 SKU 規格矩陣                                                  */
/* ------------------------------------------------------------------ */

export type ProductStatus = "active" | "inactive";

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  active: "上架中",
  inactive: "已下架",
};

/** 規格維度，例如 { name: "顏色", values: ["黑色", "白色"] }，最多 3 個維度。 */
export interface ProductDimension {
  name: string;
  values: string[];
}

/**
 * 矩陣中的一列 SKU。values 與 dimensions 逐一對應（第 i 個值屬於第 i 個維度），
 * key 是組合的穩定識別（values 以分隔符串接），維度增刪值時靠 key 保留既有列的
 * 價格/庫存/編碼，不整表重置（見 apps/admin/src/lib/sku-matrix.ts）。
 */
export interface ProductSku {
  key: string;
  values: string[];
  code: string;
  price: number;
  stock: number;
  enabled: boolean;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  brand: string;
  description: string;
  status: ProductStatus;
  /** mock：只存檔名，不真上傳、不存圖片內容 */
  imageName: string;
  dimensions: ProductDimension[];
  skus: ProductSku[];
  updatedAt: string; // ISO string
}

/** 組合 key：用不會出現在規格值裡的分隔符串接，避免 ["A-B","C"] 與 ["A","B-C"] 撞 key。 */
export function skuCombinationKey(values: string[]): string {
  return values.join("\u001f");
}

/** 統一錯誤模型：真實環境對應 HTTP status + error code。 */
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 500,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/* ------------------------------------------------------------------ */
/* 合成資料產生（deterministic：同一 seed 每次產生相同資料，方便 demo 與測試） */
/* ------------------------------------------------------------------ */

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRODUCTS: Array<{ sku: string; name: string; price: number }> = [
  { sku: "SKU-1001", name: "無線藍牙耳機 Pro", price: 2490 },
  { sku: "SKU-1002", name: "人體工學辦公椅", price: 6890 },
  { sku: "SKU-1003", name: "不鏽鋼保溫瓶 750ml", price: 590 },
  { sku: "SKU-1004", name: "機械式鍵盤 87 鍵", price: 3290 },
  { sku: "SKU-1005", name: "USB-C 七合一擴充座", price: 1590 },
  { sku: "SKU-1006", name: "有機棉素色 T 恤", price: 490 },
  { sku: "SKU-1007", name: "LED 護眼檯燈", price: 1290 },
  { sku: "SKU-1008", name: "瑜珈墊 6mm 防滑", price: 890 },
  { sku: "SKU-1009", name: "手沖咖啡壺組", price: 1890 },
  { sku: "SKU-1010", name: "行動電源 20000mAh", price: 990 },
  { sku: "SKU-1011", name: "雙肩電腦後背包", price: 2190 },
  { sku: "SKU-1012", name: "空氣清淨機濾網", price: 1190 },
];

const SURNAMES = [
  "陳",
  "林",
  "黃",
  "張",
  "李",
  "王",
  "吳",
  "劉",
  "蔡",
  "楊",
  "許",
  "鄭",
  "謝",
  "郭",
  "洪",
];
const GIVEN = [
  "小明",
  "雅婷",
  "志豪",
  "怡君",
  "建宏",
  "淑芬",
  "俊傑",
  "佳穎",
  "宗翰",
  "美玲",
  "家豪",
  "欣怡",
  "柏翰",
  "詩涵",
  "冠宇",
];
const CHANNELS: Order["channel"][] = ["官網", "蝦皮", "momo", "LINE 商店"];
const WAREHOUSES = ["桃園一倉", "台中二倉", "高雄三倉"];

function makeItems(rand: () => number): OrderItem[] {
  const count = 1 + Math.floor(rand() * 3);
  const used = new Set<number>();
  const items: OrderItem[] = [];
  for (let i = 0; i < count; i++) {
    let idx = Math.floor(rand() * PRODUCTS.length);
    while (used.has(idx)) idx = (idx + 1) % PRODUCTS.length;
    used.add(idx);
    const p = PRODUCTS[idx]!;
    items.push({
      sku: p.sku,
      name: p.name,
      qty: 1 + Math.floor(rand() * 3),
      price: p.price,
      location: `${"ABCDE"[Math.floor(rand() * 5)]}-${String(1 + Math.floor(rand() * 12)).padStart(2, "0")}-${String(1 + Math.floor(rand() * 30)).padStart(2, "0")}`,
      stock: Math.floor(rand() * 60),
    });
  }
  return items;
}

/** 合成電話格式（09XX-ddd-ddd）：保留台灣手機外觀但含字母 X，不可撥出；維持單次 rand() 呼叫避免牽動後續欄位。 */
function formatMockPhone(rand: () => number): string {
  const digits = String(10000000 + Math.floor(rand() * 89999999));
  return `09XX-${digits.slice(2, 5)}-${digits.slice(5, 8)}`;
}

export function generateOrders(count: number, seed = 20261229): Order[] {
  const rand = mulberry32(seed);
  const now = Date.now();
  const orders: Order[] = [];
  for (let i = 0; i < count; i++) {
    const items = makeItems(rand);
    const total = items.reduce((sum, it) => sum + it.price * it.qty, 0);
    // 近 30 天內分布，越近越密；前 40 筆強制為「今日」讓 KPI 有感
    const ageMs = i < 40 ? rand() * 10 * 3600_000 : Math.pow(rand(), 1.6) * 30 * 24 * 3600_000;
    const created = new Date(now - ageMs);
    const r = rand();
    const status: OrderStatus =
      i < 24
        ? "paid" // 保證揀貨台一開始就有任務
        : r < 0.14
          ? "pending"
          : r < 0.34
            ? "paid"
            : r < 0.355
              ? "picking"
              : r < 0.94
                ? "shipped"
                : "cancelled";
    orders.push({
      id: `ord-${i + 1}`,
      code: `CO${String(260000 + i)}`,
      customer: `${SURNAMES[Math.floor(rand() * SURNAMES.length)]}${GIVEN[Math.floor(rand() * GIVEN.length)]}`,
      phone: formatMockPhone(rand),
      channel: CHANNELS[Math.floor(rand() * CHANNELS.length)]!,
      status,
      total,
      items,
      createdAt: created.toISOString(),
      inventoryLocked: status === "picking" || (status === "paid" && i < 24),
      warehouse: WAREHOUSES[Math.floor(rand() * WAREHOUSES.length)]!,
    });
  }
  return orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/* ------------------------------------------------------------------ */
/* 純函式邏輯（可單元測試；React Query 快取更新都走這裡）              */
/* ------------------------------------------------------------------ */

export function filterOrders(orders: Order[], filters: OrderFilters): Order[] {
  const kw = filters.keyword.trim().toLowerCase();
  return orders.filter((o) => {
    if (filters.status !== "all" && o.status !== filters.status) return false;
    if (!kw) return true;
    return (
      o.code.toLowerCase().includes(kw) ||
      o.customer.includes(kw) ||
      o.phone.toLowerCase().includes(kw) ||
      o.items.some((it) => it.name.includes(kw) || it.sku.toLowerCase().includes(kw))
    );
  });
}

/**
 * 以最新一筆訂單看到的 stock 為目前庫存快照（訂單已依時間新到舊排序），
 * 回傳可用庫存低於 threshold 的 SKU，依庫存由低到高排序。
 */
export function getLowStockSkus(
  orders: Order[],
  threshold = DEFAULT_LOW_STOCK_THRESHOLD,
): LowStockSku[] {
  const stockSnapshot = new Map<string, LowStockSku>();
  for (const o of orders) {
    for (const it of o.items) {
      if (!stockSnapshot.has(it.sku)) {
        stockSnapshot.set(it.sku, { sku: it.sku, name: it.name, stock: it.stock });
      }
    }
  }
  return [...stockSnapshot.values()]
    .filter((item) => item.stock < threshold)
    .sort((a, b) => a.stock - b.stock || a.sku.localeCompare(b.sku));
}

export function computeKpis(orders: Order[], now = new Date()): Kpis {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let todayOrders = 0;
  let todayRevenue = 0;
  let pendingShipment = 0;
  for (const o of orders) {
    if (new Date(o.createdAt).getTime() >= startOfToday && o.status !== "cancelled") {
      todayOrders++;
      todayRevenue += o.total;
    }
    if (o.status === "paid" || o.status === "picking") pendingShipment++;
  }
  const lowStock = getLowStockSkus(orders, DEFAULT_LOW_STOCK_THRESHOLD);
  return {
    todayOrders,
    pendingShipment,
    lowStockSkus: lowStock.length,
    todayRevenue,
    totalOrders: orders.length,
  };
}

/** 樂觀更新：先在本地把訂單標記為已鎖定庫存（API 失敗時由呼叫端局部還原）。 */
export function optimisticLockInventory(orders: Order[], orderId: string): Order[] {
  return orders.map((o) =>
    o.id === orderId
      ? {
          ...o,
          inventoryLocked: true,
          items: o.items.map((it) => ({ ...it, stock: Math.max(0, it.stock - it.qty) })),
        }
      : o,
  );
}

export function optimisticShipOrder(orders: Order[], orderId: string): Order[] {
  return orders.map((o) => (o.id === orderId ? { ...o, status: "shipped" as const } : o));
}

/* ------------------------------------------------------------------ */
/* 即時事件（WebSocket 模擬器；介面比照真實 WS client）                 */
/* ------------------------------------------------------------------ */

export interface ReconnectDelayOptions {
  baseMs?: number;
  maxMs?: number;
}

export const DEFAULT_RECONNECT_BASE_MS = 1000;
export const DEFAULT_RECONNECT_MAX_MS = 30_000;
export const DEFAULT_MAX_EVENT_LOG_SIZE = 500;

/**
 * 指數退避＋Full Jitter：random() × min(maxMs, baseMs × 2^attempt)（attempt 從 0 起算）。
 * 對極大 attempt 防溢位，確保不回傳 Infinity 或 NaN。
 */
export function nextReconnectDelay(
  attempt: number,
  random: () => number = Math.random,
  opts: ReconnectDelayOptions = {
    baseMs: DEFAULT_RECONNECT_BASE_MS,
    maxMs: DEFAULT_RECONNECT_MAX_MS,
  },
): number {
  const baseMs = opts.baseMs ?? DEFAULT_RECONNECT_BASE_MS;
  const maxMs = opts.maxMs ?? DEFAULT_RECONNECT_MAX_MS;
  if (!Number.isFinite(baseMs) || !Number.isFinite(maxMs) || baseMs <= 0 || maxMs <= 0) {
    return 0;
  }
  const safeAttempt = Number.isFinite(attempt) ? Math.max(0, Math.floor(attempt)) : 0;
  const rawExp = baseMs * 2 ** safeAttempt;
  const cap = Number.isFinite(rawExp) ? Math.min(maxMs, rawExp) : maxMs;
  const r = random();
  const clampedRandom = Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0;
  return clampedRandom * cap;
}

export interface OrderCreatedEvent {
  eventId: string;
  /** 單調遞增事件序號，供重連補送 cursor 追蹤 */
  seq: number;
  type: "order.created";
  order: Order;
  at: string;
}

export interface OrderEventsSinceResult {
  events: OrderCreatedEvent[];
  cursor: number;
  truncated: boolean;
}

/** 把即時事件寫入訂單快取；以 order.id 去重（重連補送不會重複插入）。 */
export function applyOrderEvent(orders: Order[], event: OrderCreatedEvent): Order[] {
  if (orders.some((o) => o.id === event.order.id)) return orders;
  return [event.order, ...orders];
}

export type RealtimeStatus = "connected" | "disconnected" | "reconnecting";

export interface RealtimeConnectionState {
  status: RealtimeStatus;
  attempt: number;
  nextRetryAt: number | null;
}

export interface RealtimeClient {
  connect(): void;
  disconnect(): void;
  dispose(): void;
  subscribe(handler: (event: OrderCreatedEvent) => void): () => void;
  onStatus(handler: (state: RealtimeConnectionState) => void): () => void;
  /** demo 用：立即推一筆新訂單（真實環境不存在此方法，僅模擬器提供） */
  pushNow(): void;
  /** 模擬非預期斷線：自動進入 reconnecting 並依指數退避排程重試 */
  simulateDisconnect(): void;
  /** 立即重試連線（清除排程中的退避計時器） */
  reconnect(): void;
  /** demo 用：斷線 ms 毫秒，期間 server 端照常產生訂單但不推播 */
  simulateOutage(ms: number): void;
}

export interface RealtimeSimulatorOptions {
  intervalMs?: number;
  outageOrderIntervalMs?: number;
  random?: () => number;
  backoff?: ReconnectDelayOptions;
}

class RealtimeSimulator implements RealtimeClient {
  private handlers = new Set<(event: OrderCreatedEvent) => void>();
  private statusHandlers = new Set<(state: RealtimeConnectionState) => void>();
  private liveTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private outageOrderTimer: ReturnType<typeof setInterval> | null = null;
  private outageEndTimer: ReturnType<typeof setTimeout> | null = null;
  private outageUntil = 0;
  private counter = 0;
  private rand = mulberry32(987654);
  private readonly intervalMs: number;
  private readonly outageOrderIntervalMs: number;
  private readonly random: () => number;
  private readonly backoff: ReconnectDelayOptions;
  state: RealtimeConnectionState = { status: "disconnected", attempt: 0, nextRetryAt: null };

  constructor(
    private readonly db: MockDb,
    opts?: RealtimeSimulatorOptions,
  ) {
    this.intervalMs = opts?.intervalMs ?? 15_000;
    this.outageOrderIntervalMs = opts?.outageOrderIntervalMs ?? 3_000;
    this.random = opts?.random ?? Math.random;
    this.backoff = opts?.backoff ?? {
      baseMs: DEFAULT_RECONNECT_BASE_MS,
      maxMs: DEFAULT_RECONNECT_MAX_MS,
    };
  }

  private emitState(next: RealtimeConnectionState) {
    this.state = next;
    this.statusHandlers.forEach((h) => h(next));
  }

  private clearLiveTimer() {
    if (this.liveTimer) {
      clearInterval(this.liveTimer);
      this.liveTimer = null;
    }
  }

  private clearRetryTimer() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private clearOutageTimers() {
    if (this.outageOrderTimer) {
      clearInterval(this.outageOrderTimer);
      this.outageOrderTimer = null;
    }
    if (this.outageEndTimer) {
      clearTimeout(this.outageEndTimer);
      this.outageEndTimer = null;
    }
  }

  private isInOutage(): boolean {
    return this.outageUntil > 0 && Date.now() < this.outageUntil;
  }

  private establishConnection() {
    this.clearRetryTimer();
    this.clearOutageTimers();
    this.outageUntil = 0;
    this.emitState({ status: "connected", attempt: 0, nextRetryAt: null });
    if (!this.liveTimer) {
      this.liveTimer = setInterval(() => this.pushNow(), this.intervalMs);
    }
  }

  private scheduleReconnect(attemptIndex: number) {
    this.clearRetryTimer();
    const delayMs = nextReconnectDelay(attemptIndex, this.random, this.backoff);
    const nextRetryAt = Date.now() + delayMs;
    this.emitState({ status: "reconnecting", attempt: attemptIndex + 1, nextRetryAt });
    // 防止極端 random=0 在 outage 期間造成 0ms 緊密迴圈
    const timerDelay = delayMs === 0 && this.isInOutage() ? 1 : delayMs;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.attemptConnect(attemptIndex + 1);
    }, timerDelay);
  }

  private attemptConnect(nextAttemptIndexOnFail: number) {
    if (this.isInOutage()) {
      this.scheduleReconnect(nextAttemptIndexOnFail);
      return;
    }
    this.establishConnection();
  }

  connect() {
    if (this.state.status === "connected" && this.liveTimer) return;
    if (this.isInOutage()) {
      this.scheduleReconnect(this.state.attempt);
      return;
    }
    this.establishConnection();
  }

  disconnect() {
    this.clearLiveTimer();
    this.clearRetryTimer();
    this.clearOutageTimers();
    this.outageUntil = 0;
    this.emitState({ status: "disconnected", attempt: 0, nextRetryAt: null });
  }

  dispose() {
    this.disconnect();
    this.handlers.clear();
    this.statusHandlers.clear();
  }

  simulateDisconnect() {
    this.clearLiveTimer();
    this.clearRetryTimer();
    this.clearOutageTimers();
    this.outageUntil = 0;
    this.scheduleReconnect(0);
  }

  reconnect() {
    if (this.state.status === "connected") return;
    this.clearRetryTimer();
    this.attemptConnect(this.state.attempt);
  }

  simulateOutage(ms: number) {
    const duration = Math.max(0, ms);
    this.clearLiveTimer();
    this.clearRetryTimer();
    this.clearOutageTimers();
    this.outageUntil = Date.now() + duration;
    if (duration > 0) {
      this.outageOrderTimer = setInterval(() => {
        if (!this.isInOutage()) {
          this.clearOutageTimers();
          return;
        }
        this.createServerOrder();
      }, this.outageOrderIntervalMs);
      this.outageEndTimer = setTimeout(() => {
        this.clearOutageTimers();
      }, duration);
    }
    this.scheduleReconnect(0);
  }

  subscribe(handler: (event: OrderCreatedEvent) => void) {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  onStatus(handler: (state: RealtimeConnectionState) => void) {
    this.statusHandlers.add(handler);
    handler(this.state);
    return () => {
      this.statusHandlers.delete(handler);
    };
  }

  private createServerOrder(): OrderCreatedEvent {
    this.counter++;
    const items = makeItems(this.rand);
    const order: Order = {
      id: `ord-live-${Date.now()}-${this.counter}`,
      code: `CO${String(270000 + this.counter)}`,
      customer: `${SURNAMES[Math.floor(this.rand() * SURNAMES.length)]}${GIVEN[Math.floor(this.rand() * GIVEN.length)]}`,
      phone: formatMockPhone(this.rand),
      channel: CHANNELS[Math.floor(this.rand() * CHANNELS.length)]!,
      status: "paid",
      total: items.reduce((sum, it) => sum + it.price * it.qty, 0),
      items,
      createdAt: new Date().toISOString(),
      inventoryLocked: false,
      warehouse: WAREHOUSES[Math.floor(this.rand() * WAREHOUSES.length)]!,
    };
    // 同步寫入 mock DB 並配置單調遞增 seq，讓 refetch 與重連補送皆可讀到
    return this.db.recordOrderCreated(order);
  }

  pushNow() {
    if (this.state.status !== "connected") return;
    const event = this.createServerOrder();
    this.handlers.forEach((h) => h(event));
  }
}

/* ------------------------------------------------------------------ */
/* Mock REST API                                                       */
/* ------------------------------------------------------------------ */

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* 商品種子資料（合成 mock）：用維度笛卡兒積產生 SKU，價格/庫存以確定性規則變化 */
const VALUE_CODE: Record<string, string> = {
  黑色: "BLK",
  白色: "WHT",
  霧藍色: "BLU",
  S: "S",
  M: "M",
  L: "L",
  XL: "XL",
  青軸: "BLU-SW",
  茶軸: "BRN-SW",
  紅軸: "RED-SW",
  "500ml": "500",
  "750ml": "750",
  霧灰色: "GRY",
  粉色: "PNK",
  "4mm": "4MM",
  "6mm": "6MM",
  標準組: "STD",
  禮盒組: "GIFT",
};

function seedProduct(
  input: Omit<Product, "skus" | "updatedAt"> & { basePrice: number; codePrefix: string },
): Product {
  const combos = input.dimensions.reduce<string[][]>(
    (acc, dim) => acc.flatMap((prefix) => dim.values.map((v) => [...prefix, v])),
    [[]],
  );
  const skus: ProductSku[] = combos.map((values, i) => ({
    key: skuCombinationKey(values),
    values,
    code: [input.codePrefix, ...values.map((v) => VALUE_CODE[v] ?? `V${i + 1}`)].join("-"),
    price: input.basePrice + (i % 3) * 20,
    stock: 12 + ((i * 37) % 90),
    enabled: true,
  }));
  const { basePrice: _basePrice, codePrefix: _codePrefix, ...product } = input;
  return { ...product, skus, updatedAt: new Date(Date.now() - 86400_000).toISOString() };
}

function seedProducts(): Product[] {
  const products: Product[] = [
    seedProduct({
      id: "prod-tee",
      name: "有機棉素色 T 恤",
      category: "服飾",
      brand: "Commerce Basics",
      description: "有機棉材質，版型寬鬆。展示用合成商品，規格矩陣為顏色 × 尺寸。",
      status: "active",
      imageName: "tee-main.jpg",
      basePrice: 490,
      codePrefix: "TEE",
      dimensions: [
        { name: "顏色", values: ["黑色", "白色", "霧藍色"] },
        { name: "尺寸", values: ["S", "M", "L"] },
      ],
    }),
    seedProduct({
      id: "prod-earbuds",
      name: "無線藍牙耳機 Pro",
      category: "3C 電子",
      brand: "SoundLab",
      description: "主動降噪、藍牙 5.3。合成 mock 商品。",
      status: "active",
      imageName: "earbuds.jpg",
      basePrice: 2490,
      codePrefix: "EAR",
      dimensions: [{ name: "顏色", values: ["黑色", "白色"] }],
    }),
    seedProduct({
      id: "prod-keyboard",
      name: "機械式鍵盤 87 鍵",
      category: "3C 電子",
      brand: "KeyForge",
      description: "熱插拔軸座，PBT 鍵帽。合成 mock 商品。",
      status: "active",
      imageName: "keyboard.jpg",
      basePrice: 3290,
      codePrefix: "KB",
      dimensions: [
        { name: "軸體", values: ["青軸", "茶軸", "紅軸"] },
        { name: "顏色", values: ["黑色", "霧灰色"] },
      ],
    }),
    seedProduct({
      id: "prod-bottle",
      name: "不鏽鋼保溫瓶",
      category: "生活用品",
      brand: "DailyLab",
      description: "316 不鏽鋼，保溫 12 小時。合成 mock 商品。",
      status: "active",
      imageName: "bottle.jpg",
      basePrice: 590,
      codePrefix: "BOT",
      dimensions: [
        { name: "容量", values: ["500ml", "750ml"] },
        { name: "顏色", values: ["黑色", "霧灰色", "粉色"] },
      ],
    }),
    seedProduct({
      id: "prod-yogamat",
      name: "瑜珈墊防滑款",
      category: "運動戶外",
      brand: "FlexFit",
      description: "雙面防滑紋路。合成 mock 商品。",
      status: "inactive",
      imageName: "yogamat.jpg",
      basePrice: 890,
      codePrefix: "YM",
      dimensions: [
        { name: "顏色", values: ["霧藍色", "粉色", "霧灰色"] },
        { name: "厚度", values: ["4mm", "6mm"] },
      ],
    }),
    seedProduct({
      id: "prod-coffee",
      name: "手沖咖啡壺組",
      category: "生活用品",
      brand: "BrewHouse",
      description: "細口壺＋濾杯組合。合成 mock 商品。",
      status: "inactive",
      imageName: "coffee.jpg",
      basePrice: 1890,
      codePrefix: "CF",
      dimensions: [{ name: "組合", values: ["標準組", "禮盒組"] }],
    }),
  ];
  // 確定性地製造缺貨與停用組合，讓 storefront 規格選擇器能展示
  // 「缺貨不可選 / 停用組合標示」，admin 矩陣也看得到對應狀態。
  const tweak = (productId: string, values: string[], patch: Partial<ProductSku>) => {
    const product = products.find((p) => p.id === productId);
    const sku = product?.skus.find((s) => s.key === skuCombinationKey(values));
    if (sku) Object.assign(sku, patch);
  };
  tweak("prod-tee", ["霧藍色", "L"], { stock: 0 });
  tweak("prod-keyboard", ["紅軸", "霧灰色"], { enabled: false });
  tweak("prod-bottle", ["750ml", "粉色"], { stock: 0 });
  return products;
}

class MockDb {
  private orders: Order[] | null = null;
  private products: Product[] | null = null;
  private eventSeq = 0;
  private eventLog: OrderCreatedEvent[] = [];
  private readonly maxEventLogSize: number;

  constructor(opts?: { maxEventLogSize?: number }) {
    this.maxEventLogSize = opts?.maxEventLogSize ?? DEFAULT_MAX_EVENT_LOG_SIZE;
  }

  allProducts(): Product[] {
    if (!this.products) this.products = seedProducts();
    // 回傳深拷貝，避免呼叫端（表單）直接改到 mock DB 內部狀態
    return structuredClone(this.products);
  }
  productById(id: string): Product {
    const found = this.allProducts().find((p) => p.id === id);
    if (!found) throw new ApiError("PRODUCT_NOT_FOUND", "找不到這項商品", 404);
    return found;
  }
  saveProduct(product: Product): Product {
    const all = this.products ?? seedProducts();
    const saved: Product = {
      ...structuredClone(product),
      id: product.id || `prod-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    const idx = all.findIndex((p) => p.id === saved.id);
    this.products =
      idx >= 0 ? [...all.slice(0, idx), saved, ...all.slice(idx + 1)] : [saved, ...all];
    return structuredClone(saved);
  }
  all(): Order[] {
    if (!this.orders) this.orders = generateOrders(10_000);
    return this.orders;
  }
  prepend(order: Order) {
    const all = this.all();
    if (!all.some((o) => o.id === order.id)) this.orders = [order, ...all];
  }
  recordOrderCreated(order: Order): OrderCreatedEvent {
    this.prepend(order);
    const seq = ++this.eventSeq;
    const event: OrderCreatedEvent = {
      eventId: `evt-${order.id}`,
      seq,
      type: "order.created",
      order,
      at: new Date().toISOString(),
    };
    this.eventLog.push(event);
    if (this.eventLog.length > this.maxEventLogSize) {
      this.eventLog.splice(0, this.eventLog.length - this.maxEventLogSize);
    }
    return event;
  }
  eventsSince(cursor: number): OrderEventsSinceResult {
    const latestSeq = this.eventSeq;
    if (this.eventLog.length === 0) {
      return { events: [], cursor: latestSeq, truncated: false };
    }
    const oldestKeptSeq = this.eventLog[0]!.seq;
    if (cursor < oldestKeptSeq - 1) {
      return { events: [], cursor: latestSeq, truncated: true };
    }
    const events = this.eventLog.filter((e) => e.seq > cursor).sort((a, b) => a.seq - b.seq);
    return { events, cursor: latestSeq, truncated: false };
  }
  update(orderId: string, patch: (o: Order) => Order): Order {
    const all = this.all();
    const idx = all.findIndex((o) => o.id === orderId);
    if (idx < 0) throw new ApiError("ORDER_NOT_FOUND", "找不到這筆訂單", 404);
    const updated = patch(all[idx]!);
    this.orders = [...all.slice(0, idx), updated, ...all.slice(idx + 1)];
    return updated;
  }
}

export interface CommerceApi {
  /**
   * 取得訂單資料集。注意：mock 為了示範萬筆虛擬捲動，一次回傳 10,000 筆；
   * 真實環境應改為 server-side 篩選＋分頁（見 docs/adr 與 README 的 mock 邊界）。
   */
  fetchOrders(): Promise<Order[]>;
  /** 取得大於 cursor 的訂單事件（依 seq 排序）；若事件紀錄已被截斷則 truncated 為 true。 */
  fetchOrderEventsSince(cursor: number): Promise<OrderEventsSinceResult>;
  lockInventory(orderId: string, opts?: { simulateFailure?: boolean }): Promise<Order>;
  shipOrder(orderId: string, opts?: { simulateFailure?: boolean }): Promise<Order>;
  listProducts(): Promise<Product[]>;
  getProduct(id: string): Promise<Product>;
  /** 新增（id 為空字串）或更新商品；simulateFailure 沿用頂欄開關演儲存失敗。 */
  saveProduct(product: Product, opts?: { simulateFailure?: boolean }): Promise<Product>;
}

function createMockApi(db: MockDb, opts?: { delayMs?: number }): CommerceApi {
  const wait = (ms: number) => {
    const duration = opts?.delayMs ?? ms;
    return duration > 0 ? delay(duration) : Promise.resolve();
  };
  return {
    async fetchOrders() {
      await wait(180);
      return db.all();
    },
    async fetchOrderEventsSince(cursor) {
      await wait(150);
      return db.eventsSince(cursor);
    },
    async lockInventory(orderId, callOpts) {
      await wait(600);
      if (callOpts?.simulateFailure) {
        throw new ApiError(
          "INVENTORY_LOCK_FAILED",
          "庫存鎖定失敗：倉庫系統暫時無回應（模擬）",
          503,
        );
      }
      return db.update(orderId, (o) => {
        if (o.inventoryLocked) throw new ApiError("ALREADY_LOCKED", "這筆訂單已鎖定庫存", 409);
        return {
          ...o,
          inventoryLocked: true,
          items: o.items.map((it) => ({ ...it, stock: Math.max(0, it.stock - it.qty) })),
        };
      });
    },
    async shipOrder(orderId, callOpts) {
      await wait(500);
      if (callOpts?.simulateFailure) {
        throw new ApiError("SHIP_FAILED", "出貨失敗：物流系統暫時無回應（模擬）", 503);
      }
      return db.update(orderId, (o) => ({ ...o, status: "shipped" as const }));
    },
    async listProducts() {
      await wait(150);
      return db.allProducts();
    },
    async getProduct(id) {
      await wait(150);
      return db.productById(id);
    },
    async saveProduct(product, callOpts) {
      await wait(650);
      if (callOpts?.simulateFailure) {
        throw new ApiError(
          "PRODUCT_SAVE_FAILED",
          "商品儲存失敗：伺服器暫時無回應（模擬），表單資料未遺失",
          503,
        );
      }
      return db.saveProduct(product);
    },
  };
}

const mockDb = new MockDb();

export const mockApi: CommerceApi = createMockApi(mockDb);

/** 建立獨立的 mock API 與 RealtimeClient 實例（供單元測試隔離狀態與自訂事件上限）。 */
export function createMockRealtimeStack(opts?: {
  maxEventLogSize?: number;
  apiDelayMs?: number;
  realtime?: RealtimeSimulatorOptions;
}): { api: CommerceApi; realtime: RealtimeClient } {
  const db = new MockDb({ maxEventLogSize: opts?.maxEventLogSize });
  return {
    api: createMockApi(db, { delayMs: opts?.apiDelayMs }),
    realtime: new RealtimeSimulator(db, opts?.realtime),
  };
}

/**
 * Storefront 商品目錄（server-safe 讀取介面）。
 *
 * 與 CommerceApi 的差別：同步、唯讀、只回上架商品，設計給 Next.js
 * Server Component / generateStaticParams / sitemap 在 build 與 ISR
 * revalidate 時直接呼叫。真實環境對應「商品目錄讀取 API + CDN 快取」，
 * 後台改商品後以 revalidatePath / revalidateTag 失效（見 ADR-0004）。
 * 注意：只能在 server 端 import 使用；client component 只應收到
 * 單一商品的 props，避免把整個 mock DB 打進 client bundle。
 */
export interface StorefrontCatalog {
  /** 全部上架商品（下架商品不出現在 storefront 與 sitemap）。 */
  listActiveProducts(): Product[];
  /** 上架商品詳情；不存在或已下架回傳 null（呼叫端走 notFound）。 */
  getActiveProduct(id: string): Product | null;
}

export const storefrontCatalog: StorefrontCatalog = {
  listActiveProducts() {
    return mockDb.allProducts().filter((p) => p.status === "active");
  },
  getActiveProduct(id) {
    return mockDb.allProducts().find((p) => p.id === id && p.status === "active") ?? null;
  },
};

export const realtime: RealtimeClient = new RealtimeSimulator(mockDb);
