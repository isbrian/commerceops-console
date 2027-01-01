"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo } from "react";
import { Badge, Card, Skeleton } from "@commerceops/ui";
import { computeKpis } from "@commerceops/api-client";
import { StatusBadge } from "@/components/StatusBadge";
import { lowStockSkus } from "@/lib/analytics";
import { maskMoney } from "@/lib/rbac";
import { formatDateTime, useOrders } from "@/lib/queries";
import { useAppStore } from "@/store/useAppStore";

// 圖表 lazy load：不進儀表板首屏主 bundle（效能預算，見 docs/performance-budget.md）
const SalesChart = dynamic(() => import("@/components/SalesChart"), {
  ssr: false,
  loading: () => <Skeleton className="h-[244px] w-full" />,
});

const ChannelChart = dynamic(() => import("@/components/ChannelChart"), {
  ssr: false,
  loading: () => <Skeleton className="h-[410px] w-full md:h-[222px]" />,
});

export default function DashboardPage() {
  const role = useAppStore((s) => s.role);
  const { data: orders, isLoading, isError } = useOrders();

  const kpis = useMemo(() => (orders ? computeKpis(orders) : null), [orders]);
  const recent = useMemo(() => (orders ? orders.slice(0, 8) : []), [orders]);
  const lowStock = useMemo(() => (orders ? lowStockSkus(orders).slice(0, 6) : []), [orders]);

  const kpiCards = kpis
    ? [
        {
          label: "今日訂單",
          value: kpis.todayOrders.toLocaleString("zh-TW"),
          hint: "即時推播進來會即時增加",
          testId: "kpi-today-orders",
        },
        {
          label: "待出貨",
          value: kpis.pendingShipment.toLocaleString("zh-TW"),
          hint: "已付款＋揀貨中",
          testId: "kpi-pending",
        },
        {
          label: "低庫存 SKU",
          value: String(kpis.lowStockSkus),
          hint: "可用庫存 < 8",
          testId: "kpi-low-stock",
        },
        {
          label: "今日營收（mock）",
          value: maskMoney(role, kpis.todayRevenue),
          hint: "唯讀角色會遮罩金額",
          testId: "kpi-revenue",
        },
      ]
    : [];

  return (
    <div className="space-y-5" aria-busy={isLoading || undefined}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">儀表板</h1>
          <p className="mt-0.5 text-sm leading-[1.75] text-slate-500">
            資料集共{" "}
            <span className="inline-block min-w-[6ch] text-center tabular-nums">
              {kpis ? kpis.totalOrders.toLocaleString("zh-TW") : "—"}
            </span>{" "}
            筆合成訂單，KPI 與列表共用同一份 React Query 快取。
          </p>
        </div>
        <Badge tone="amber">合成資料 mock・非真實營運數字</Badge>
      </div>

      {isLoading ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="min-w-0 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
              >
                <Skeleton className="h-5 w-20" />
                <Skeleton className="mt-1.5 h-[28px] w-24" />
                <Skeleton className="mt-2 h-4 w-32" />
              </div>
            ))}
          </div>
          <div className="grid gap-5 xl:grid-cols-3">
            <Skeleton className="h-[320px] xl:col-span-2" />
            <Skeleton className="h-[320px]" />
          </div>
        </>
      ) : isError || !orders || !kpis ? (
        <p className="text-sm leading-[1.75] text-rose-600">
          資料載入失敗（mock API），請重新整理。
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {kpiCards.map((card) => (
              <div
                key={card.label}
                className="min-w-0 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
              >
                <p className="text-[13px] font-medium text-slate-500">{card.label}</p>
                <p
                  className="mt-1.5 text-[28px] font-bold leading-none tracking-tight tabular-nums"
                  data-testid={card.testId}
                >
                  {card.value}
                </p>
                <p className="mt-2 text-xs text-slate-500">{card.hint}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <Card title="近 14 天銷售趨勢" className="xl:col-span-2">
              <SalesChart orders={orders} />
            </Card>
            <Card title="低庫存警示">
              {lowStock.length === 0 ? (
                <p className="text-sm text-slate-500">目前沒有低庫存 SKU。</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {lowStock.map((i) => (
                    <li
                      key={i.sku}
                      className="flex items-center justify-between gap-2 py-2.5 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-700">{i.name}</p>
                        <p className="text-xs text-slate-500">{i.sku}</p>
                      </div>
                      <Badge tone={i.stock <= 3 ? "rose" : "amber"}>剩 {i.stock}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card title="通路別營收與訂單數">
            <ChannelChart orders={orders} />
          </Card>

          <Card
            title="最新訂單"
            action={
              <Link
                href="/orders"
                className="text-[13px] font-medium text-teal-700 hover:underline"
              >
                查看全部 10,000 筆 →
              </Link>
            }
          >
            <ul className="divide-y divide-slate-100">
              {recent.map((o) => (
                <li
                  key={o.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm"
                >
                  <span className="font-mono font-medium text-slate-800">{o.code}</span>
                  <span className="text-slate-600">{o.customer}</span>
                  <span className="text-slate-500">{o.channel}</span>
                  <span className="text-slate-500">{formatDateTime(o.createdAt)}</span>
                  <span className="ml-auto flex items-center gap-3">
                    <span className="font-medium">{maskMoney(role, o.total)}</span>
                    <StatusBadge status={o.status} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
