import { useSyncExternalStore } from "react";
import { rateMetric, type WebVitalEntry, type WebVitalName, type WebVitalSource } from "./rate";

export interface WebVitalsSnapshot {
  initialPathname: string | null;
  currentPathname: string | null;
  metrics: Partial<Record<WebVitalName, WebVitalEntry>>;
  unsupported: Partial<Record<WebVitalName, boolean>>;
}

const SERVER_SNAPSHOT: WebVitalsSnapshot = Object.freeze({
  initialPathname: null,
  currentPathname: null,
  metrics: Object.freeze({}),
  unsupported: Object.freeze({}),
});

let snapshot: WebVitalsSnapshot = {
  initialPathname: null,
  currentPathname: null,
  metrics: {},
  unsupported: {},
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeWebVitals(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getWebVitalsSnapshot(): WebVitalsSnapshot {
  return snapshot;
}

/**
 * 寫入量測值：
 * - `final`（來自 useReportWebVitals）一律覆寫既有值；
 * - `live`（來自原生 PerformanceObserver）不會覆蓋已定案的 `final` 值。
 */
export function recordWebVital(name: WebVitalName, value: number, source: WebVitalSource): void {
  if (!Number.isFinite(value) || value < 0) return;

  const existing = snapshot.metrics[name];
  if (existing?.source === "final" && source === "live") {
    return;
  }

  const nextEntry: WebVitalEntry = {
    name,
    value,
    rating: rateMetric(name, value),
    source,
  };

  if (
    existing &&
    existing.value === nextEntry.value &&
    existing.source === nextEntry.source &&
    existing.rating === nextEntry.rating
  ) {
    return;
  }

  snapshot = {
    ...snapshot,
    metrics: {
      ...snapshot.metrics,
      [name]: nextEntry,
    },
  };
  emit();
}

export function markWebVitalUnsupported(name: WebVitalName): void {
  if (snapshot.unsupported[name]) return;
  snapshot = {
    ...snapshot,
    unsupported: {
      ...snapshot.unsupported,
      [name]: true,
    },
  };
  emit();
}

/**
 * 記錄路由路徑：
 * - 首次設定記錄 initialPathname（TTFB/FCP/LCP 保留初次載入值）；
 * - 軟導覽切換路由時只更新 currentPathname，不清空既有量測值，
 *   CLS/INP 持續累計整個瀏覽工作階段。
 */
export function setWebVitalsPathname(pathname: string): void {
  const nextInitial = snapshot.initialPathname ?? pathname;
  if (snapshot.initialPathname === nextInitial && snapshot.currentPathname === pathname) {
    return;
  }
  snapshot = {
    ...snapshot,
    initialPathname: nextInitial,
    currentPathname: pathname,
  };
  emit();
}

/** 僅供單元測試重設模組狀態。 */
export function resetWebVitalsStore(): void {
  snapshot = {
    initialPathname: null,
    currentPathname: null,
    metrics: {},
    unsupported: {},
  };
  emit();
}

export function useWebVitalsSnapshot(): WebVitalsSnapshot {
  return useSyncExternalStore(subscribeWebVitals, getWebVitalsSnapshot, () => SERVER_SNAPSHOT);
}
