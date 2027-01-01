/**
 * 站內 Demo 導覽步驟定義與 localStorage 狀態正規化純函式。
 * 注意：本模組僅供延後載入的 DemoGuide 與單元測試匯入，不可被 AppShell 靜態匯入，
 * 以避免步驟文案與正規化邏輯進入各路由 First Load JS。
 */

import { STOREFRONT_URL } from "@/lib/site-config";

export const DEMO_GUIDE_STORAGE_KEY = "commerceops:demo-guide";
export const DEMO_GUIDE_VERSION = 1 as const;

export interface DemoGuideStep {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly href?: string;
  readonly external?: boolean;
  readonly autoDetect: boolean;
}

export const DEMO_GUIDE_STEPS = [
  {
    id: "realtime-order",
    title: "即時接單",
    description: "按頂欄「立即模擬新訂單」，觀察 KPI、通知與訂單未讀徽章同步更新。",
    href: "/",
    autoDetect: true,
  },
  {
    id: "realtime-reconnect",
    title: "斷線重連與補送",
    description: "按「模擬斷線 10 秒（補送示範）」或模擬斷線再重連，觀察自動補送與去重。",
    href: "/",
    autoDetect: true,
  },
  {
    id: "rbac-role-switch",
    title: "RBAC 切角色",
    description: "切換頂欄「角色」為倉管或唯讀，觀察側欄權限、路由守衛與金額遮罩。",
    href: "/",
    autoDetect: true,
  },
  {
    id: "optimistic-rollback",
    title: "鎖庫存失敗回滾",
    description: "勾選「模擬 API 失敗」後到訂單管理鎖定已付款未鎖定訂單，觀察樂觀更新回滾。",
    href: "/orders",
    autoDetect: true,
  },
  {
    id: "wms-picking",
    title: "WMS 揀貨出貨",
    description: "在揀貨台選擇任務，以 ↑↓ 與 Enter 逐項確認品項後完成出貨。",
    href: "/picking",
    autoDetect: false,
  },
  {
    id: "sku-matrix",
    title: "SKU 矩陣",
    description: "在商品編輯頁新增規格值，觀察矩陣展開保留既定價格與跨列驗證。",
    href: "/products/prod-tee",
    autoDetect: false,
  },
  {
    id: "design-system",
    title: "Design System 與資料視覺化",
    description: "造訪 Design System 展示頁，檢視設計 token、對比度與圖表元件。",
    href: "/design-system",
    autoDetect: true,
  },
  {
    id: "web-vitals",
    title: "Web Vitals 面板",
    description: "展開左下角的 Web Vitals 徽章，檢視目前瀏覽器的即時效能指標。",
    autoDetect: false,
  },
  {
    id: "storefront",
    title: "Storefront 前台",
    description: "開啟新分頁瀏覽 SSG 消費者前台與商品規格選擇器。",
    href: STOREFRONT_URL,
    external: true,
    autoDetect: false,
  },
] as const satisfies readonly DemoGuideStep[];

export type DemoGuideStepId = (typeof DEMO_GUIDE_STEPS)[number]["id"];

export interface DemoGuideState {
  version: typeof DEMO_GUIDE_VERSION;
  dismissed: boolean;
  done: DemoGuideStepId[];
}

const VALID_STEP_IDS = new Set<string>(DEMO_GUIDE_STEPS.map((step) => step.id));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createDefaultGuideState(): DemoGuideState {
  return {
    version: DEMO_GUIDE_VERSION,
    dismissed: false,
    done: [],
  };
}

/**
 * localStorage 是外部輸入：JSON 解析失敗、型別不符、版本不符、done 含未知或重複 id、
 * dismissed 非布林，一律修正或重置為預設值，絕不 throw。
 */
export function normalizeGuideState(raw: unknown): DemoGuideState {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return createDefaultGuideState();
    }
  }

  if (!isRecord(parsed) || parsed.version !== DEMO_GUIDE_VERSION) {
    return createDefaultGuideState();
  }

  const dismissed = typeof parsed.dismissed === "boolean" ? parsed.dismissed : false;

  const done: DemoGuideStepId[] = [];
  if (Array.isArray(parsed.done)) {
    const seen = new Set<string>();
    for (const item of parsed.done) {
      if (typeof item === "string" && VALID_STEP_IDS.has(item) && !seen.has(item)) {
        seen.add(item);
        done.push(item as DemoGuideStepId);
      }
    }
  }

  return {
    version: DEMO_GUIDE_VERSION,
    dismissed,
    done,
  };
}

export function readGuideState(): DemoGuideState {
  try {
    if (typeof window === "undefined") return createDefaultGuideState();
    const raw = window.localStorage.getItem(DEMO_GUIDE_STORAGE_KEY);
    if (raw === null) return createDefaultGuideState();
    return normalizeGuideState(raw);
  } catch {
    return createDefaultGuideState();
  }
}

export function writeGuideState(state: DemoGuideState): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DEMO_GUIDE_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // 隱私模式或 storage 禁用時靜默降級
  }
}
