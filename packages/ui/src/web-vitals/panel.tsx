"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "../index";
import { WEB_VITAL_NAMES, formatMetricValue, type WebVitalName, type WebVitalRating } from "./rate";
import { useWebVitalsSnapshot } from "./store";

const STORAGE_KEY = "commerceops:web-vitals-open";
const PANEL_ID = "web-vitals-panel";
const LAB_REPORT_URL =
  "https://github.com/isbrian/commerceops-console/blob/main/docs/performance-budget.md";

const RATING_STYLE: Record<WebVitalRating, { badge: string; icon: string; label: string }> = {
  good: {
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/25",
    icon: "✓",
    label: "良好",
  },
  "needs-improvement": {
    badge: "bg-amber-50 text-amber-700 ring-amber-600/25",
    icon: "!",
    label: "待改善",
  },
  poor: {
    badge: "bg-rose-50 text-rose-700 ring-rose-600/25",
    icon: "✕",
    label: "不佳",
  },
};

const METRIC_DESC: Record<WebVitalName, string> = {
  LCP: "最大內容繪製",
  FCP: "首次內容繪製",
  TTFB: "首位元組時間",
  CLS: "累計版面偏移",
  INP: "互動回應延遲",
};

function readStoredOpen(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeStoredOpen(open: boolean): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, open ? "1" : "0");
    }
  } catch {
    // 隱私模式或 storage 禁用時靜默降級
  }
}

/**
 * 僅在面板展開時掛載並訂閱 useWebVitalsSnapshot：
 * 收合狀態下不註冊 useSyncExternalStore listener，避免 PerformanceObserver
 * 在使用者輸入／點擊時觸發同步 React re-render 干擾頁面的 useDeferredValue 排程。
 */
function WebVitalsPanelBody({ onClose }: { onClose: () => void }) {
  const snapshot = useWebVitalsSnapshot();

  return (
    <section
      id={PANEL_ID}
      role="region"
      aria-label="Web Vitals 即時量測面板"
      data-testid="web-vitals-panel"
      className="w-[320px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3.5 text-slate-800 shadow-xl"
    >
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Web Vitals 即時量測</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            量測自初次載入頁面：{snapshot.initialPathname ?? "/"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="收合 Web Vitals 面板"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          <span aria-hidden>✕</span>
        </button>
      </div>

      <ul className="mt-2.5 space-y-2">
        {WEB_VITAL_NAMES.map((name) => {
          const entry = snapshot.metrics[name];
          const isUnsupported = Boolean(snapshot.unsupported[name]);
          const isSessionMetric = name === "CLS" || name === "INP";
          const style = entry ? RATING_STYLE[entry.rating] : null;

          let valueText: string;
          if (isUnsupported) {
            valueText = "此瀏覽器不支援";
          } else if (entry) {
            valueText = formatMetricValue(name, entry.value);
          } else if (name === "INP") {
            valueText = "與頁面互動後量測";
          } else {
            valueText = "等待量測";
          }

          return (
            <li
              key={name}
              data-testid={`web-vital-${name}`}
              className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2"
            >
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-xs font-semibold text-slate-900">{name}</span>
                  <span className="text-xs text-slate-600">{METRIC_DESC[name]}</span>
                </div>
                {isSessionMetric && !isUnsupported ? (
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {entry?.source === "final" ? "已定案" : "即時值，離開頁面時定案"}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  data-testid={`web-vital-value-${name}`}
                  className={cn(
                    "text-xs tabular-nums",
                    entry ? "font-mono font-semibold text-slate-900" : "text-slate-600",
                  )}
                >
                  {valueText}
                </span>
                {style ? (
                  <span
                    data-testid={`web-vital-rating-${name}`}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                      style.badge,
                    )}
                  >
                    <span aria-hidden>{style.icon}</span>
                    <span>{style.label}</span>
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
        <p>這是你瀏覽器的即時量測（field），資料不會傳出瀏覽器。</p>
        <a
          href={LAB_REPORT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-teal-700 underline hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
        >
          檢視 Lab 效能預算報告
          <span aria-hidden>↗</span>
        </a>
      </div>
    </section>
  );
}

export interface WebVitalsPanelProps {
  /** 控制左下角水平偏移（例如 admin 桌機版避開側欄）。 */
  leftOffsetClass?: string;
}

export function WebVitalsPanel({ leftOffsetClass = "left-4" }: WebVitalsPanelProps) {
  const [open, setOpen] = useState<boolean>(() => readStoredOpen());
  const toggleRef = useRef<HTMLButtonElement>(null);

  const setOpenPersisted = (next: boolean) => {
    setOpen(next);
    writeStoredOpen(next);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (typeof document !== "undefined" && document.querySelector("dialog[open]")) {
        return;
      }
      event.preventDefault();
      setOpenPersisted(false);
      toggleRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div
      className={cn(
        "fixed bottom-4 z-40 flex flex-col items-start gap-2 transition-[left] motion-reduce:transition-none",
        leftOffsetClass,
      )}
    >
      {open ? (
        <WebVitalsPanelBody
          onClose={() => {
            setOpenPersisted(false);
            toggleRef.current?.focus();
          }}
        />
      ) : null}

      <button
        ref={toggleRef}
        type="button"
        onClick={() => setOpenPersisted(!open)}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        data-testid="web-vitals-toggle"
        className={cn(
          "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-slate-300 bg-white text-xs font-semibold text-slate-800 shadow-md transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 motion-reduce:transition-none",
          open ? "gap-2 px-3.5" : "h-11 w-11 gap-0 px-0 sm:h-auto sm:w-auto sm:gap-2 sm:px-3.5",
        )}
      >
        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-teal-600" aria-hidden />
        <span className={cn(!open && "sr-only sm:not-sr-only")}>CWV</span>
        <span className="sr-only">
          {open ? " 收合 Web Vitals 即時量測面板" : " 展開 Web Vitals 即時量測面板"}
        </span>
      </button>
    </div>
  );
}

export default WebVitalsPanel;
