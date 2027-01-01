export type WebVitalName = "LCP" | "CLS" | "INP" | "FCP" | "TTFB";
export type WebVitalRating = "good" | "needs-improvement" | "poor";
export type WebVitalSource = "live" | "final";

export interface WebVitalEntry {
  name: WebVitalName;
  value: number;
  rating: WebVitalRating;
  source: WebVitalSource;
}

export const WEB_VITAL_NAMES: readonly WebVitalName[] = ["LCP", "FCP", "TTFB", "CLS", "INP"];

/**
 * web.dev Core Web Vitals 評等門檻：[good 上限, needs-improvement 上限]。
 * 等於門檻值歸屬較佳等級（value <= good -> good；value <= poor -> needs-improvement）。
 */
export const WEB_VITAL_THRESHOLDS: Record<WebVitalName, readonly [number, number]> = {
  LCP: [2500, 4000],
  CLS: [0.1, 0.25],
  INP: [200, 500],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};

const TRACKED_SET = new Set<string>(WEB_VITAL_NAMES);

export function isTrackedWebVitalName(name: string): name is WebVitalName {
  return TRACKED_SET.has(name);
}

export function rateMetric(name: WebVitalName, value: number): WebVitalRating {
  const [goodLimit, poorLimit] = WEB_VITAL_THRESHOLDS[name];
  if (value <= goodLimit) return "good";
  if (value <= poorLimit) return "needs-improvement";
  return "poor";
}

export function formatMetricValue(name: WebVitalName, value: number): string {
  if (name === "CLS") {
    return value.toFixed(3);
  }
  return `${Math.round(value)} ms`;
}
