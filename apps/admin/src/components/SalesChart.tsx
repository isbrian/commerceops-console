"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Order } from "@commerceops/api-client";
import { tokens } from "@commerceops/ui";
import { dailySales, formatWan, niceTicks, xAxisLabelStep } from "@/lib/analytics";

const CHART_HEIGHT = 220;
const PAD_TOP = 16;
const PAD_RIGHT = 14;
const PAD_BOTTOM = 28;
const PAD_LEFT = 54;
const DEFAULT_WIDTH = 640;

/**
 * 近 14 天銷售趨勢（手寫 SVG，不引圖表庫：後台首屏 bundle 預算優先）。
 * 由儀表板以 next/dynamic lazy load，圖表程式碼不進首屏主 bundle。
 */
export default function SalesChart({ orders }: { orders: Order[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(DEFAULT_WIDTH);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const points = useMemo(() => dailySales(orders, 14), [orders]);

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

  const svgWidth = Math.max(280, containerWidth);
  const plotW = Math.max(1, svgWidth - PAD_LEFT - PAD_RIGHT);
  const plotH = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

  const maxRevenue = useMemo(() => Math.max(0, ...points.map((p) => p.revenue)), [points]);
  const yScale = useMemo(() => niceTicks(maxRevenue, 10_000), [maxRevenue]);
  const labelStep = useMemo(() => xAxisLabelStep(points.length, plotW, 52), [points.length, plotW]);

  const stepX = points.length > 1 ? plotW / (points.length - 1) : 0;
  const coords = useMemo(
    () =>
      points.map((p, i) => ({
        x: PAD_LEFT + i * stepX,
        y: PAD_TOP + plotH - (yScale.max > 0 ? (p.revenue / yScale.max) * plotH : 0),
        ...p,
      })),
    [points, stepX, plotH, yScale.max],
  );

  const line = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const baselineY = PAD_TOP + plotH;
  const area =
    coords.length > 0
      ? `${coords[0]!.x},${baselineY} ${line} ${coords[coords.length - 1]!.x},${baselineY}`
      : "";

  const safeActiveIndex =
    activeIndex !== null && activeIndex >= 0 && activeIndex < coords.length ? activeIndex : null;
  const active = safeActiveIndex !== null ? coords[safeActiveIndex]! : null;

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (points.length === 0) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveIndex((prev) => (prev === null ? 0 : Math.min(points.length - 1, prev + 1)));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveIndex((prev) => (prev === null ? points.length - 1 : Math.max(0, prev - 1)));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(points.length - 1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setActiveIndex(null);
    }
  };

  // Tooltip 水平位置夾在容器範圍內，避免 390px 窄螢幕時左右裁切
  const tooltipLeft = active ? Math.min(Math.max(active.x, 84), Math.max(84, svgWidth - 84)) : 0;

  return (
    <div>
      <div
        ref={containerRef}
        tabIndex={0}
        role="group"
        aria-label="近 14 天銷售趨勢互動圖表，使用左右方向鍵切換日期、Home 與 End 跳至首尾、Escape 關閉提示"
        data-testid="sales-chart-interactive"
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
          viewBox={`0 0 ${svgWidth} ${CHART_HEIGHT}`}
          className="block h-[220px] w-full select-none"
          role="img"
          aria-label="近 14 天銷售趨勢圖"
        >
          {/* 水平格線與 Y 軸刻度（萬為單位） */}
          {yScale.ticks.map((tick) => {
            const y = PAD_TOP + plotH - (yScale.max > 0 ? (tick / yScale.max) * plotH : 0);
            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  x2={svgWidth - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  stroke={tokens.color.border}
                  strokeWidth="1"
                />
                <text
                  x={PAD_LEFT - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill={tokens.color.textMuted}
                >
                  {formatWan(tick)}
                </text>
              </g>
            );
          })}

          {/* 淡色面積與 2px 折線（單一系列色，不加圖例） */}
          {area ? <polygon points={area} fill={tokens.color.chart} opacity="0.08" /> : null}
          {line ? (
            <polyline
              points={line}
              fill="none"
              stroke={tokens.color.chart}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}

          {/* X 軸日期標籤（依容器寬度抽稀，確保不重疊） */}
          {coords.map((c, i) => {
            const showLabel = (coords.length - 1 - i) % labelStep === 0;
            if (!showLabel) return null;
            return (
              <text
                key={c.dateKey}
                x={c.x}
                y={CHART_HEIGHT - 8}
                textAnchor="middle"
                fontSize="11"
                fill={tokens.color.textMuted}
              >
                {c.label}
              </text>
            );
          })}

          {/* 十字準線（垂直線）與聚焦/hover 資料點標記（直徑 9px ≥ 8px） */}
          {active ? (
            <g>
              <line
                x1={active.x}
                x2={active.x}
                y1={PAD_TOP}
                y2={baselineY}
                stroke={tokens.color.textMuted}
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle cx={active.x} cy={active.y} r="8" fill={tokens.color.chart} opacity="0.18" />
              <circle
                cx={active.x}
                cy={active.y}
                r="4.5"
                fill={tokens.color.surface}
                stroke={tokens.color.chart}
                strokeWidth="2.5"
              />
            </g>
          ) : null}

          {/* 放大命中範圍：每個日期對應整條垂直條帶 */}
          {coords.map((c, i) => {
            const bandStart = i === 0 ? PAD_LEFT : c.x - stepX / 2;
            const bandEnd = i === coords.length - 1 ? svgWidth - PAD_RIGHT : c.x + stepX / 2;
            return (
              <rect
                key={`hit-${c.dateKey}`}
                x={bandStart}
                y={PAD_TOP}
                width={Math.max(1, bandEnd - bandStart)}
                height={plotH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setActiveIndex(i)}
                onPointerDown={() => setActiveIndex(i)}
              />
            );
          })}
        </svg>

        {active ? (
          <div
            data-testid="sales-chart-tooltip"
            style={{ left: `${tooltipLeft}px`, top: "8px" }}
            className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-md"
          >
            <p className="font-semibold text-slate-900">{active.label}</p>
            <p className="text-slate-600 tabular-nums">
              {active.count.toLocaleString("zh-TW")} 筆・NT${" "}
              {active.revenue.toLocaleString("zh-TW")}
            </p>
          </div>
        ) : null}
      </div>

      {/* 螢幕閱讀器即時朗讀目前聚焦的資料點 */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {active
          ? `${active.label}，${active.count.toLocaleString("zh-TW")} 筆訂單，營收 NT$ ${active.revenue.toLocaleString("zh-TW")}`
          : ""}
      </div>

      {/* 無障礙資料表檢視 */}
      <table className="sr-only">
        <caption>近 14 天銷售趨勢資料表</caption>
        <thead>
          <tr>
            <th scope="col">日期</th>
            <th scope="col">訂單數</th>
            <th scope="col">營收（NT$）</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.dateKey}>
              <th scope="row">{p.label}</th>
              <td>{p.count.toLocaleString("zh-TW")}</td>
              <td>NT$ {p.revenue.toLocaleString("zh-TW")}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-1 text-xs leading-[1.75] text-slate-500">
        統計截至昨日（不含今日），合成資料（mock），滑過、點擊或以 Tab＋方向鍵檢視當日筆數與營收。
      </p>
    </div>
  );
}
