/**
 * 依 web.dev 定義實作的即時量測純演算法（用於頁面可見期間的即時預覽；
 * 正式定案值仍由 next/web-vitals 的 useReportWebVitals 覆寫）。
 */

export interface LayoutShiftSample {
  value: number;
  startTime: number;
  hadRecentInput: boolean;
}

export interface EventTimingSample {
  duration: number;
  interactionId: number;
}

export interface LcpSample {
  startTime: number;
}

/**
 * CLS：session window（相鄰事件間隔 < 1s、單一視窗總長 ≤ 5s）取最大視窗總和，
 * 扣除 hadRecentInput === true 的偏移。無偏移時為 0。
 */
export function createClsCalculator() {
  let maxSessionValue = 0;
  let sessionValue = 0;
  let firstEntryTime = 0;
  let lastEntryTime = 0;
  let hasEntriesInWindow = false;

  return {
    addEntry(entry: LayoutShiftSample): number {
      if (entry.hadRecentInput) {
        return maxSessionValue;
      }

      const withinGap = hasEntriesInWindow && entry.startTime - lastEntryTime < 1000;
      const withinWindow = hasEntriesInWindow && entry.startTime - firstEntryTime <= 5000;

      if (withinGap && withinWindow) {
        sessionValue += entry.value;
        lastEntryTime = entry.startTime;
      } else {
        sessionValue = entry.value;
        firstEntryTime = entry.startTime;
        lastEntryTime = entry.startTime;
        hasEntriesInWindow = true;
      }

      if (sessionValue > maxSessionValue) {
        maxSessionValue = sessionValue;
      }
      return maxSessionValue;
    },
    getValue(): number {
      return maxSessionValue;
    },
  };
}

/**
 * INP：以 interactionId 分組取每次互動的最大 duration；
 * 互動次數 < 50 時取最差一次，>= 50 時每 50 次忽略 1 個最高值（近似 p98）。
 */
export function createInpCalculator() {
  const interactionsById = new Map<number, number>();

  function getValue(): number | null {
    const count = interactionsById.size;
    if (count === 0) return null;
    const sorted = Array.from(interactionsById.values()).sort((a, b) => b - a);
    const index = Math.min(sorted.length - 1, Math.floor(count / 50));
    return sorted[index] ?? null;
  }

  return {
    addEntry(entry: EventTimingSample): number | null {
      if (!entry.interactionId || entry.interactionId <= 0) {
        return getValue();
      }
      const prev = interactionsById.get(entry.interactionId);
      if (prev === undefined || entry.duration > prev) {
        interactionsById.set(entry.interactionId, entry.duration);
      }
      return getValue();
    },
    getInteractionCount(): number {
      return interactionsById.size;
    },
    getValue,
  };
}

/**
 * LCP：取最後一個 largest-contentful-paint entry 的 startTime，
 * 第一次使用者輸入後呼叫 stop() 停止更新。
 */
export function createLcpCalculator() {
  let value: number | null = null;
  let stopped = false;

  return {
    addEntry(entry: LcpSample): number | null {
      if (!stopped) {
        value = Math.max(0, entry.startTime);
      }
      return value;
    },
    stop(): void {
      stopped = true;
    },
    isStopped(): boolean {
      return stopped;
    },
    getValue(): number | null {
      return value;
    },
  };
}
