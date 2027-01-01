import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  WEB_VITAL_THRESHOLDS,
  createClsCalculator,
  createInpCalculator,
  createLcpCalculator,
  detectUnsupportedWebVitals,
  formatMetricValue,
  getWebVitalsSnapshot,
  handleNextWebVitalMetric,
  markWebVitalUnsupported,
  rateMetric,
  recordWebVital,
  resetWebVitalsStore,
  setWebVitalsPathname,
  startLiveWebVitalsObservers,
  type WebVitalName,
} from "@commerceops/ui/web-vitals";
import { WebVitalsPanel } from "@commerceops/ui/web-vitals/panel";

beforeEach(() => {
  resetWebVitalsStore();
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("rateMetric：web.dev 門檻與邊界值", () => {
  const cases: Array<{ name: WebVitalName; good: number; poor: number; eps: number }> = [
    { name: "LCP", good: 2500, poor: 4000, eps: 1 },
    { name: "CLS", good: 0.1, poor: 0.25, eps: 0.001 },
    { name: "INP", good: 200, poor: 500, eps: 1 },
    { name: "FCP", good: 1800, poor: 3000, eps: 1 },
    { name: "TTFB", good: 800, poor: 1800, eps: 1 },
  ];

  for (const { name, good, poor, eps } of cases) {
    it(`${name}：門檻 [${good}, ${poor}] 兩個邊界歸屬正確（等於門檻歸較佳等級）`, () => {
      expect(WEB_VITAL_THRESHOLDS[name]).toEqual([good, poor]);
      expect(rateMetric(name, 0)).toBe("good");
      expect(rateMetric(name, good)).toBe("good");
      expect(rateMetric(name, good + eps)).toBe("needs-improvement");
      expect(rateMetric(name, poor)).toBe("needs-improvement");
      expect(rateMetric(name, poor + eps)).toBe("poor");
    });
  }

  it("formatMetricValue：CLS 顯示小數點後三位，其餘為四捨五入 ms", () => {
    expect(formatMetricValue("CLS", 0)).toBe("0.000");
    expect(formatMetricValue("CLS", 0.0426)).toBe("0.043");
    expect(formatMetricValue("LCP", 1234.6)).toBe("1235 ms");
    expect(formatMetricValue("INP", 48.2)).toBe("48 ms");
  });
});

describe("即時量測純演算法（web.dev 定義）", () => {
  it("CLS：session window（間隔 < 1s、視窗 ≤ 5s）取最大總和，忽略 hadRecentInput", () => {
    const cls = createClsCalculator();
    expect(cls.getValue()).toBe(0);

    // 視窗 1：0ms -> 600ms -> 1200ms，總和 0.08（忽略 hadRecentInput: true）
    cls.addEntry({ value: 0.03, startTime: 0, hadRecentInput: false });
    cls.addEntry({ value: 0.5, startTime: 300, hadRecentInput: true });
    cls.addEntry({ value: 0.05, startTime: 600, hadRecentInput: false });
    expect(cls.getValue()).toBeCloseTo(0.08, 6);

    // 間隔 >= 1000ms（600 -> 1600），開新視窗 2：總和 0.12（大於視窗 1）
    cls.addEntry({ value: 0.07, startTime: 1600, hadRecentInput: false });
    cls.addEntry({ value: 0.05, startTime: 2400, hadRecentInput: false });
    expect(cls.getValue()).toBeCloseTo(0.12, 6);

    // 距離視窗 2 第一筆（1600）超過 5000ms（6601），強制切新視窗 3（0.04 < 0.12，保留最大 0.12）
    cls.addEntry({ value: 0.02, startTime: 3300, hadRecentInput: false });
    cls.addEntry({ value: 0.02, startTime: 4200, hadRecentInput: false });
    cls.addEntry({ value: 0.02, startTime: 5100, hadRecentInput: false });
    cls.addEntry({ value: 0.02, startTime: 6000, hadRecentInput: false });
    // 視窗 2 累計 0.07 + 0.05 + 0.02*4 = 0.20（6000 - 1600 = 4400 <= 5000）
    expect(cls.getValue()).toBeCloseTo(0.2, 6);

    // 6601 - 1600 = 5001 > 5000，切新視窗，單筆 0.04 不會疊到前一個視窗
    cls.addEntry({ value: 0.04, startTime: 6601, hadRecentInput: false });
    expect(cls.getValue()).toBeCloseTo(0.2, 6);
  });

  it("INP：以 interactionId 分組取最大，< 50 次取最差，>= 50 次每 50 次忽略 1 個最高值", () => {
    const inp = createInpCalculator();
    expect(inp.getValue()).toBeNull();

    // 忽略沒有 interactionId 的事件
    inp.addEntry({ duration: 999, interactionId: 0 });
    expect(inp.getValue()).toBeNull();

    // 同一個 interactionId 取較大 duration
    inp.addEntry({ duration: 40, interactionId: 1 });
    inp.addEntry({ duration: 120, interactionId: 1 });
    inp.addEntry({ duration: 80, interactionId: 2 });
    expect(inp.getInteractionCount()).toBe(2);
    expect(inp.getValue()).toBe(120);

    // 補滿到 49 次互動：仍取最差（最高值 400）
    inp.addEntry({ duration: 400, interactionId: 3 });
    for (let id = 4; id <= 49; id++) {
      inp.addEntry({ duration: 50, interactionId: id });
    }
    expect(inp.getInteractionCount()).toBe(49);
    expect(inp.getValue()).toBe(400);

    // 第 50 次互動加入：floor(50 / 50) = 1，忽略最高值 400，取第二高 120
    inp.addEntry({ duration: 60, interactionId: 50 });
    expect(inp.getInteractionCount()).toBe(50);
    expect(inp.getValue()).toBe(120);

    // 再補 50 次互動到 100 次：floor(100 / 50) = 2，忽略前兩個最高值（400、120），取第三高 80
    for (let id = 51; id <= 100; id++) {
      inp.addEntry({ duration: 50, interactionId: id });
    }
    expect(inp.getInteractionCount()).toBe(100);
    expect(inp.getValue()).toBe(80);
  });

  it("LCP：取最後一個 entry 的 startTime，第一次使用者輸入（stop）後停止更新", () => {
    const lcp = createLcpCalculator();
    expect(lcp.getValue()).toBeNull();

    expect(lcp.addEntry({ startTime: 850 })).toBe(850);
    expect(lcp.addEntry({ startTime: 1420 })).toBe(1420);

    lcp.stop();
    expect(lcp.isStopped()).toBe(true);
    expect(lcp.addEntry({ startTime: 3200 })).toBe(1420);
    expect(lcp.getValue()).toBe(1420);
  });
});

describe("WebVitals store：正式值覆寫與軟導覽保留策略", () => {
  it("正式值（final）可覆寫即時值（live），即時值不會降級覆蓋正式值", () => {
    recordWebVital("LCP", 1200, "live");
    expect(getWebVitalsSnapshot().metrics.LCP).toEqual({
      name: "LCP",
      value: 1200,
      rating: "good",
      source: "live",
    });

    handleNextWebVitalMetric({ name: "LCP", value: 1350 });
    expect(getWebVitalsSnapshot().metrics.LCP).toEqual({
      name: "LCP",
      value: 1350,
      rating: "good",
      source: "final",
    });

    // live 不能覆蓋 final
    recordWebVital("LCP", 2600, "live");
    expect(getWebVitalsSnapshot().metrics.LCP?.value).toBe(1350);
    expect(getWebVitalsSnapshot().metrics.LCP?.source).toBe("final");
  });

  it("路由軟導覽切換時保留初次載入的 TTFB/FCP/LCP 與 initialPathname，CLS/INP 持續累計", () => {
    setWebVitalsPathname("/");
    handleNextWebVitalMetric({ name: "TTFB", value: 120 });
    handleNextWebVitalMetric({ name: "FCP", value: 450 });
    handleNextWebVitalMetric({ name: "LCP", value: 980 });
    recordWebVital("CLS", 0.01, "live");
    recordWebVital("INP", 48, "live");

    // 軟導覽切到 /orders
    setWebVitalsPathname("/orders");
    const afterNav = getWebVitalsSnapshot();
    expect(afterNav.initialPathname).toBe("/");
    expect(afterNav.currentPathname).toBe("/orders");
    expect(afterNav.metrics.TTFB?.value).toBe(120);
    expect(afterNav.metrics.FCP?.value).toBe(450);
    expect(afterNav.metrics.LCP?.value).toBe(980);

    // 新頁面互動與偏移持續累計
    recordWebVital("CLS", 0.035, "live");
    recordWebVital("INP", 96, "live");
    expect(getWebVitalsSnapshot().metrics.CLS?.value).toBe(0.035);
    expect(getWebVitalsSnapshot().metrics.INP?.value).toBe(96);
  });
});

describe("延後掛載與瀏覽器支援偵測（buffered: true 實測）", () => {
  it("Reporter 掛載晚於 LCP 之後，仍透過 buffered: true 讀回 LCP、CLS 與 INP", () => {
    const observedCalls: Array<{ type?: string; buffered?: boolean }> = [];
    const bufferedData: Record<string, Array<Record<string, unknown>>> = {
      "largest-contentful-paint": [{ startTime: 1120 }],
      "layout-shift": [{ value: 0.02, startTime: 400, hadRecentInput: false }],
      event: [{ duration: 64, interactionId: 7 }],
      "first-input": [],
    };

    class MockPerformanceObserver {
      static supportedEntryTypes = [
        "largest-contentful-paint",
        "paint",
        "layout-shift",
        "event",
        "first-input",
      ];
      private callback: (list: { getEntries: () => unknown[] }) => void;

      constructor(cb: (list: { getEntries: () => unknown[] }) => void) {
        this.callback = cb;
      }

      observe(options: { type?: string; buffered?: boolean }) {
        observedCalls.push(options);
        const type = options.type;
        if (options.buffered && type && bufferedData[type]) {
          this.callback({ getEntries: () => bufferedData[type]! });
        }
      }

      disconnect() {}
    }

    const origObserver = globalThis.PerformanceObserver;
    const origEventTiming = globalThis.PerformanceEventTiming;
    // @ts-expect-error test mock
    globalThis.PerformanceObserver = MockPerformanceObserver;
    // @ts-expect-error test mock
    globalThis.PerformanceEventTiming = function MockEventTiming() {};
    // @ts-expect-error test mock
    globalThis.PerformanceEventTiming.prototype = { interactionId: 0 };

    try {
      const stop = startLiveWebVitalsObservers();
      expect(observedCalls.some((o) => o.type === "largest-contentful-paint" && o.buffered)).toBe(
        true,
      );
      expect(observedCalls.some((o) => o.type === "layout-shift" && o.buffered)).toBe(true);
      expect(observedCalls.some((o) => o.type === "event" && o.buffered)).toBe(true);

      const snap = getWebVitalsSnapshot();
      expect(snap.metrics.LCP?.value).toBe(1120);
      expect(snap.metrics.CLS?.value).toBeCloseTo(0.02, 6);
      expect(snap.metrics.INP?.value).toBe(64);
      stop();
    } finally {
      globalThis.PerformanceObserver = origObserver;
      globalThis.PerformanceEventTiming = origEventTiming;
    }
  });

  it("瀏覽器缺少 layout-shift / event（如 Safari）時回報不支援清單", () => {
    const origObserver = globalThis.PerformanceObserver;
    // @ts-expect-error test mock
    globalThis.PerformanceObserver = {
      supportedEntryTypes: ["paint", "largest-contentful-paint"],
    };

    try {
      const unsupported = detectUnsupportedWebVitals();
      expect(unsupported).toContain("CLS");
      expect(unsupported).toContain("INP");
      expect(unsupported).not.toContain("LCP");
      expect(unsupported).not.toContain("FCP");
    } finally {
      globalThis.PerformanceObserver = origObserver;
    }
  });
});

describe("WebVitalsPanel UI 與鍵盤無障礙", () => {
  it("預設收合；展開後顯示指標、評等文字/圖示、即時提示、隱私說明與 lab 連結；Esc 收合並歸還焦點", () => {
    setWebVitalsPathname("/orders");
    handleNextWebVitalMetric({ name: "LCP", value: 1200 });
    handleNextWebVitalMetric({ name: "FCP", value: 2200 });
    handleNextWebVitalMetric({ name: "TTFB", value: 2100 });
    recordWebVital("CLS", 0, "live");
    markWebVitalUnsupported("INP");

    render(<WebVitalsPanel />);

    const toggle = screen.getByTestId("web-vitals-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "web-vitals-panel");
    expect(screen.queryByTestId("web-vitals-panel")).not.toBeInTheDocument();

    fireEvent.click(toggle);
    const panel = screen.getByTestId("web-vitals-panel");
    expect(panel).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(panel.querySelector("[aria-live]")).toBeNull();

    expect(screen.getByText(/量測自初次載入頁面：\/orders/)).toBeInTheDocument();
    expect(screen.getByTestId("web-vital-value-LCP")).toHaveTextContent("1200 ms");
    expect(screen.getByTestId("web-vital-rating-LCP")).toHaveTextContent("良好");
    expect(screen.getByTestId("web-vital-rating-FCP")).toHaveTextContent("待改善");
    expect(screen.getByTestId("web-vital-rating-TTFB")).toHaveTextContent("不佳");
    expect(screen.getByTestId("web-vital-value-CLS")).toHaveTextContent("0.000");
    expect(screen.getByText("即時值，離開頁面時定案")).toBeInTheDocument();
    expect(screen.getByTestId("web-vital-value-INP")).toHaveTextContent("此瀏覽器不支援");

    expect(
      screen.getByText("這是你瀏覽器的即時量測（field），資料不會傳出瀏覽器。"),
    ).toBeInTheDocument();
    const labLink = screen.getByRole("link", { name: /檢視 Lab 效能預算報告/ });
    expect(labLink).toHaveAttribute(
      "href",
      "https://github.com/isbrian/commerceops-console/blob/main/docs/performance-budget.md",
    );
    expect(labLink).toHaveAttribute("target", "_blank");
    expect(labLink).toHaveAttribute("rel", "noopener noreferrer");

    // 按 Esc 收合且焦點回到徽章
    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    expect(screen.queryByTestId("web-vitals-panel")).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });

  it("localStorage 讀取失敗時降級為預設收合，且 INP 未量測顯示互動提示", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });

    render(<WebVitalsPanel />);
    const toggle = screen.getByTestId("web-vitals-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    expect(screen.getByTestId("web-vital-value-LCP")).toHaveTextContent("等待量測");
    expect(screen.getByTestId("web-vital-value-INP")).toHaveTextContent("與頁面互動後量測");
  });

  it("WCAG 2.5.3：收合與展開狀態的徽章按鈕皆以可見文字 CWV 開頭，不設衝突 aria-label", () => {
    render(<WebVitalsPanel />);
    const toggle = screen.getByTestId("web-vitals-toggle");

    expect(toggle).not.toHaveAttribute("aria-label");
    expect(toggle).toHaveAccessibleName(/^CWV\b/);

    fireEvent.click(toggle);
    expect(toggle).not.toHaveAttribute("aria-label");
    expect(toggle).toHaveAccessibleName(/^CWV\b/);
  });

  it("收合狀態下不訂閱 store，背景寫入指標不觸發面板 re-render", () => {
    let renderCount = 0;
    function CountingWrapper() {
      renderCount++;
      return <WebVitalsPanel />;
    }

    render(<CountingWrapper />);
    const initialRenders = renderCount;

    act(() => {
      recordWebVital("LCP", 1100, "live");
      recordWebVital("INP", 32, "live");
      recordWebVital("CLS", 0.01, "live");
    });

    expect(renderCount).toBe(initialRenders);
  });
});
