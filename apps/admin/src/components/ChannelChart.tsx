"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Order } from "@commerceops/api-client";
import { tokens } from "@commerceops/ui";
import {
  formatWan,
  formatWanNumber,
  niceTicksForWidth,
  salesByChannel,
  type ChannelSales,
} from "@/lib/analytics";

const PAD_TOP = 6;
const PAD_RIGHT = 86;
const PAD_BOTTOM = 24;
const PAD_LEFT = 68;
const ROW_HEIGHT = 34;
const BAR_HEIGHT = 16;
const BAR_RADIUS = 4;
const DEFAULT_WIDTH = 360;

/** 繪製左側貼齊基線、右側（資料端）4px 圓角的水平長條路徑。 */
function rightRoundedBarPath(x: number, y: number, w: number, h: number, radius: number): string {
  if (w <= 0) return "";
  const r = Math.min(radius, w, h / 2);
  return [
    `M ${x} ${y}`,
    `H ${x + w - r}`,
    `A ${r} ${r} 0 0 1 ${x + w} ${y + r}`,
    `V ${y + h - r}`,
    `A ${r} ${r} 0 0 1 ${x + w - r} ${y + h}`,
    `H ${x}`,
    "Z",
  ].join(" ");
}

interface BarPanelProps {
  title: string;
  ariaLabel: string;
  chartTestId: string;
  barTestId: string;
  data: ChannelSales[];
  metric: "revenue" | "count";
}

function HorizontalBarPanel({
  title,
  ariaLabel,
  chartTestId,
  barTestId,
  data,
  metric,
}: BarPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(DEFAULT_WIDTH);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 0) {
        setContainerWidth(Math.round(width));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (activeIndex === null) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setActiveIndex(null);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [activeIndex]);

  const svgWidth = Math.max(260, containerWidth);
  const plotW = Math.max(1, svgWidth - PAD_LEFT - PAD_RIGHT);
  const svgHeight = PAD_TOP + data.length * ROW_HEIGHT + PAD_BOTTOM;
  const plotBottom = PAD_TOP + data.length * ROW_HEIGHT;

  const maxValue = useMemo(
    () => Math.max(0, ...data.map((d) => (metric === "revenue" ? d.revenue : d.count))),
    [data, metric],
  );
  const formatAxisTick = (tick: number) =>
    metric === "revenue" ? formatWanNumber(tick) : tick.toLocaleString("zh-TW");

  const xScale = useMemo(
    () =>
      niceTicksForWidth(maxValue, plotW, {
        unit: metric === "revenue" ? 10_000 : 1,
        formatTick: (tick) =>
          metric === "revenue" ? formatWanNumber(tick) : tick.toLocaleString("zh-TW"),
      }),
    [maxValue, plotW, metric],
  );

  const formatBarValue = (d: ChannelSales) =>
    metric === "revenue" ? formatWan(d.revenue) : `${d.count.toLocaleString("zh-TW")} 筆`;

  const safeActiveIndex =
    activeIndex !== null && activeIndex >= 0 && activeIndex < data.length ? activeIndex : null;
  const active = safeActiveIndex !== null ? data[safeActiveIndex]! : null;

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (data.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      setActiveIndex((prev) => (prev === null ? 0 : Math.min(data.length - 1, prev + 1)));
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveIndex((prev) => (prev === null ? data.length - 1 : Math.max(0, prev - 1)));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(data.length - 1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setActiveIndex(null);
    }
  };

  return (
    <div data-testid={chartTestId}>
      <h3 className="mb-2 text-[13px] font-semibold text-slate-900">{title}</h3>
      <div
        ref={containerRef}
        tabIndex={0}
        role="group"
        aria-label={`${title}互動長條圖，使用方向鍵切換通路、Home 與 End 跳至首尾、Escape 關閉提示`}
        onFocus={() => setActiveIndex((prev) => (prev === null ? 0 : prev))}
        onBlur={() => setActiveIndex(null)}
        onKeyDown={handleKeyDown}
        onMouseLeave={() => {
          if (document.activeElement !== containerRef.current) {
            setActiveIndex(null);
          }
        }}
        className="relative rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
      >
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="block h-[166px] w-full select-none"
          role="img"
          aria-label={ariaLabel}
        >
          {/* 垂直格線與 X 軸刻度（單位已在標題標示，刻度僅顯示數值） */}
          {xScale.ticks.map((tick) => {
            const x = PAD_LEFT + (xScale.max > 0 ? (tick / xScale.max) * plotW : 0);
            return (
              <g key={tick}>
                <line
                  x1={x}
                  x2={x}
                  y1={PAD_TOP}
                  y2={plotBottom}
                  stroke={tokens.color.border}
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={svgHeight - 6}
                  textAnchor="middle"
                  fontSize="11"
                  fill={tokens.color.textMuted}
                >
                  {formatAxisTick(tick)}
                </text>
              </g>
            );
          })}

          {/* 4 個通路水平長條 */}
          {data.map((d, i) => {
            const rowY = PAD_TOP + i * ROW_HEIGHT;
            const barY = rowY + (ROW_HEIGHT - BAR_HEIGHT) / 2;
            const value = metric === "revenue" ? d.revenue : d.count;
            const barW = xScale.max > 0 ? (value / xScale.max) * plotW : 0;
            const isActive = safeActiveIndex === i;
            const barPath = rightRoundedBarPath(PAD_LEFT, barY, barW, BAR_HEIGHT, BAR_RADIUS);

            return (
              <g key={d.channel}>
                {isActive ? (
                  <rect
                    x={0}
                    y={rowY + 2}
                    width={svgWidth}
                    height={ROW_HEIGHT - 4}
                    rx={6}
                    fill={tokens.color.background}
                  />
                ) : null}
                <text
                  x={PAD_LEFT - 8}
                  y={rowY + ROW_HEIGHT / 2 + 4}
                  textAnchor="end"
                  fontSize="12"
                  fill={tokens.color.text}
                >
                  {d.channel}
                </text>
                {barPath ? (
                  <path
                    data-testid={barTestId}
                    d={barPath}
                    fill={tokens.color.chart}
                    opacity={safeActiveIndex === null || isActive ? 1 : 0.55}
                  />
                ) : (
                  <rect
                    data-testid={barTestId}
                    x={PAD_LEFT}
                    y={barY}
                    width={0}
                    height={BAR_HEIGHT}
                    fill={tokens.color.chart}
                  />
                )}
                <text
                  x={PAD_LEFT + barW + 6}
                  y={rowY + ROW_HEIGHT / 2 + 4}
                  textAnchor="start"
                  fontSize="11"
                  fill={tokens.color.text}
                >
                  {formatBarValue(d)}
                </text>
                {/* 整列放大命中區 */}
                <rect
                  x={0}
                  y={rowY}
                  width={svgWidth}
                  height={ROW_HEIGHT}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveIndex(i)}
                  onPointerDown={() => setActiveIndex(i)}
                />
              </g>
            );
          })}
        </svg>

        {active ? (
          <div
            data-testid={`${chartTestId}-tooltip`}
            style={{
              top: `${Math.max(4, PAD_TOP + safeActiveIndex! * ROW_HEIGHT - 4)}px`,
              right: "8px",
            }}
            className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-md"
          >
            <p className="font-semibold text-slate-900">{active.channel}</p>
            <p className="text-slate-600 tabular-nums">
              {metric === "revenue"
                ? `NT$ ${active.revenue.toLocaleString("zh-TW")}（${active.count.toLocaleString("zh-TW")} 筆）`
                : `${active.count.toLocaleString("zh-TW")} 筆（NT$ ${active.revenue.toLocaleString("zh-TW")}）`}
            </p>
          </div>
        ) : null}
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {active
          ? `${title}：${active.channel}，${
              metric === "revenue"
                ? `營收 NT$ ${active.revenue.toLocaleString("zh-TW")}，${active.count.toLocaleString("zh-TW")} 筆訂單`
                : `${active.count.toLocaleString("zh-TW")} 筆訂單，營收 NT$ ${active.revenue.toLocaleString("zh-TW")}`
            }`
          : ""}
      </div>
    </div>
  );
}

/**
 * 通路別營收與訂單數（並排 small multiples 水平長條圖，不使用雙軸）。
 * 手機寬度自動改為上下堆疊，以 next/dynamic lazy load。
 */
export default function ChannelChart({ orders }: { orders: Order[] }) {
  const data = useMemo(() => salesByChannel(orders), [orders]);

  return (
    <div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <HorizontalBarPanel
          title="通路營收（NT$ 萬）"
          ariaLabel="通路營收長條圖"
          chartTestId="channel-revenue-chart"
          barTestId="channel-revenue-bar"
          data={data}
          metric="revenue"
        />
        <HorizontalBarPanel
          title="通路訂單數（筆）"
          ariaLabel="通路訂單數長條圖"
          chartTestId="channel-orders-chart"
          barTestId="channel-orders-bar"
          data={data}
          metric="count"
        />
      </div>

      {/* 無障礙資料表檢視 */}
      <table className="sr-only">
        <caption>各通路營收與訂單數資料表</caption>
        <thead>
          <tr>
            <th scope="col">通路</th>
            <th scope="col">訂單數</th>
            <th scope="col">營收（NT$）</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.channel}>
              <th scope="row">{d.channel}</th>
              <td>{d.count.toLocaleString("zh-TW")}</td>
              <td>NT$ {d.revenue.toLocaleString("zh-TW")}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-2 text-xs leading-[1.75] text-slate-500">
        合成資料（mock），各通路營收與訂單數分圖呈現，滑過、點擊或以 Tab＋方向鍵檢視明細。
      </p>
    </div>
  );
}
