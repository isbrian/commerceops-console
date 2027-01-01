"use client";

import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { handleNextWebVitalMetric, useLiveWebVitals } from "@commerceops/ui/web-vitals";
import { WebVitalsPanel, type WebVitalsPanelProps } from "@commerceops/ui/web-vitals/panel";

/**
 * 透過動態 import 延後載入，避免 next/web-vitals（~3.5 kB gzip）與面板 UI 進入 First Load JS；
 * 內部 PerformanceObserver 皆採 buffered: true，延後掛載於 LCP 之後仍可完整讀回指標。
 */
export default function WebVitalsReporter({ leftOffsetClass }: WebVitalsPanelProps) {
  const pathname = usePathname();
  useLiveWebVitals(pathname);
  useReportWebVitals(handleNextWebVitalMetric);
  return <WebVitalsPanel leftOffsetClass={leftOffsetClass} />;
}
