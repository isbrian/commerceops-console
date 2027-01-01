"use client";

import { useEffect } from "react";
import { createClsCalculator, createInpCalculator, createLcpCalculator } from "./live-metrics";
import { isTrackedWebVitalName, type WebVitalName } from "./rate";
import { markWebVitalUnsupported, recordWebVital, setWebVitalsPathname } from "./store";

interface LayoutShiftEntry extends PerformanceEntry {
  value?: number;
  hadRecentInput?: boolean;
}

interface EventTimingEntry extends PerformanceEntry {
  interactionId?: number;
}

/**
 * 以 PerformanceObserver.supportedEntryTypes 判斷目前瀏覽器不支援的指標
 * （例如 Safari 不支援 layout-shift / INP 的 interactionId）。
 */
export function detectUnsupportedWebVitals(): WebVitalName[] {
  const unsupported: WebVitalName[] = [];

  if (typeof performance === "undefined" || typeof performance.getEntriesByType !== "function") {
    unsupported.push("TTFB");
  }

  const supported =
    typeof PerformanceObserver !== "undefined" &&
    Array.isArray(PerformanceObserver.supportedEntryTypes)
      ? PerformanceObserver.supportedEntryTypes
      : null;

  if (!supported) {
    unsupported.push("LCP", "FCP", "CLS", "INP");
    return unsupported;
  }

  if (!supported.includes("largest-contentful-paint")) unsupported.push("LCP");
  if (!supported.includes("paint")) unsupported.push("FCP");
  if (!supported.includes("layout-shift")) unsupported.push("CLS");

  const hasInteractionId =
    typeof PerformanceEventTiming !== "undefined" &&
    "interactionId" in PerformanceEventTiming.prototype;
  if (!supported.includes("event") || !hasInteractionId) {
    unsupported.push("INP");
  }

  return unsupported;
}

/**
 * 啟動原生 PerformanceObserver（buffered: true）提供頁面可見期間的即時量測值。
 * 即使延後掛載於 LCP 之後，buffered: true 仍能讀回既有瀏覽器緩衝紀錄。
 */
export function startLiveWebVitalsObservers(): () => void {
  const unsupported = detectUnsupportedWebVitals();
  const unsupportedSet = new Set<WebVitalName>(unsupported);
  for (const name of unsupported) {
    markWebVitalUnsupported(name);
  }

  const observers: PerformanceObserver[] = [];
  const cleanups: Array<() => void> = [];

  // CLS（無偏移時即時顯示 0）
  if (!unsupportedSet.has("CLS")) {
    const cls = createClsCalculator();
    recordWebVital("CLS", 0, "live");
    try {
      const obs = new PerformanceObserver((list) => {
        for (const raw of list.getEntries()) {
          const entry = raw as LayoutShiftEntry;
          if (typeof entry.value === "number") {
            const next = cls.addEntry({
              value: entry.value,
              startTime: entry.startTime,
              hadRecentInput: Boolean(entry.hadRecentInput),
            });
            recordWebVital("CLS", next, "live");
          }
        }
      });
      obs.observe({ type: "layout-shift", buffered: true });
      observers.push(obs);
    } catch {
      markWebVitalUnsupported("CLS");
    }
  }

  // INP（監聽 event + first-input，確保首次快速點擊也能即時反映）
  if (!unsupportedSet.has("INP")) {
    const inp = createInpCalculator();
    const handleEventEntries = (list: PerformanceObserverEntryList) => {
      for (const raw of list.getEntries()) {
        const entry = raw as EventTimingEntry;
        const next = inp.addEntry({
          duration: entry.duration,
          interactionId: entry.interactionId ?? 0,
        });
        if (next !== null) {
          recordWebVital("INP", next, "live");
        }
      }
    };

    try {
      const eventObs = new PerformanceObserver(handleEventEntries);
      // ponytail: native: PerformanceObserver durationThreshold=16 捕捉快速互動 | upgrade if: 需嚴格對齊 web-vitals 預設 40ms
      eventObs.observe({
        type: "event",
        buffered: true,
        durationThreshold: 16,
      } as PerformanceObserverInit);
      observers.push(eventObs);
    } catch {
      markWebVitalUnsupported("INP");
    }

    try {
      const firstInputObs = new PerformanceObserver(handleEventEntries);
      firstInputObs.observe({ type: "first-input", buffered: true });
      observers.push(firstInputObs);
    } catch {
      // 部分環境可能不支援 first-input，不影響 event observer
    }
  }

  // LCP（取最後一個 largest-contentful-paint，首次使用者輸入後停止更新）
  if (!unsupportedSet.has("LCP")) {
    const lcp = createLcpCalculator();
    try {
      const lcpObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const next = lcp.addEntry({ startTime: entry.startTime });
          if (next !== null) {
            recordWebVital("LCP", next, "live");
          }
        }
      });
      lcpObs.observe({ type: "largest-contentful-paint", buffered: true });
      observers.push(lcpObs);

      const stopLcp = (event: Event) => {
        if (!event.isTrusted || lcp.isStopped()) return;
        lcp.stop();
        lcpObs.disconnect();
      };

      if (typeof window !== "undefined") {
        window.addEventListener("pointerdown", stopLcp, { capture: true, once: true });
        window.addEventListener("keydown", stopLcp, { capture: true, once: true });
        cleanups.push(() => {
          window.removeEventListener("pointerdown", stopLcp, { capture: true });
          window.removeEventListener("keydown", stopLcp, { capture: true });
        });
      }
    } catch {
      markWebVitalUnsupported("LCP");
    }
  }

  return () => {
    for (const obs of observers) {
      obs.disconnect();
    }
    for (const fn of cleanups) {
      fn();
    }
  };
}

/**
 * 供 Next.js 的 useReportWebVitals 傳入的穩定 callback（模組層級常數避免重跑 useEffect）。
 */
export function handleNextWebVitalMetric(metric: { name: string; value: number }): void {
  if (isTrackedWebVitalName(metric.name)) {
    recordWebVital(metric.name, metric.value, "final");
  }
}

/**
 * 供 app 層 Reporter 元件呼叫的共用 hook：同步路由路徑並啟動即時 PerformanceObserver。
 */
export function useLiveWebVitals(pathname: string | null): void {
  useEffect(() => {
    if (pathname) {
      setWebVitalsPathname(pathname);
    }
  }, [pathname]);

  useEffect(() => {
    return startLiveWebVitalsObservers();
  }, []);
}
