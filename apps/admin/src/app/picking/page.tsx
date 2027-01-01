"use client";

import { useMemo, useRef, useState } from "react";
import { Badge, Button, Card, EmptyState, Skeleton, cn } from "@commerceops/ui";
import type { Order } from "@commerceops/api-client";
import { StatusBadge } from "@/components/StatusBadge";
import { can } from "@/lib/rbac";
import { useOrders, useShipOrder } from "@/lib/queries";
import { useAppStore } from "@/store/useAppStore";

type ItemState = "todo" | "confirmed" | "shortage" | "damaged";

const ITEM_STATE_LABEL: Record<ItemState, string> = {
  todo: "待揀",
  confirmed: "已確認",
  shortage: "缺貨",
  damaged: "破損",
};

/**
 * WMS 揀貨台：任務佇列由「已付款且已鎖定庫存」的訂單生成，
 * 逐項確認支援鍵盤（↑↓ 移動、Enter/空白確認，掃碼槍友善），
 * 全部品項處理完（確認或異常回報）才能出貨，出貨後狀態流轉回訂單列表與 KPI。
 */
export default function PickingPage() {
  const role = useAppStore((s) => s.role);
  const canOperate = can(role, "picking:operate");
  const { data: orders, isLoading } = useOrders();
  const shipOrder = useShipOrder();

  const tasks = useMemo(
    () =>
      (orders ?? []).filter(
        (o) => (o.status === "paid" || o.status === "picking") && o.inventoryLocked,
      ),
    [orders],
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected: Order | null = tasks.find((t) => t.id === selectedId) ?? tasks[0] ?? null;

  const [itemStates, setItemStates] = useState<Record<string, Record<string, ItemState>>>({});
  const [activeSelection, setActiveSelection] = useState<{ orderId: string; index: number }>({
    orderId: "",
    index: 0,
  });
  const listRef = useRef<HTMLDivElement>(null);

  if (isLoading) return <Skeleton className="h-96" />;

  const activeIndex =
    selected && activeSelection.orderId === selected.id
      ? Math.min(activeSelection.index, Math.max(0, selected.items.length - 1))
      : 0;

  const setActiveIndex = (next: number | ((prev: number) => number)) => {
    if (!selected) return;
    setActiveSelection((prev) => {
      const current = prev.orderId === selected.id ? prev.index : 0;
      const index = typeof next === "function" ? next(current) : next;
      return { orderId: selected.id, index };
    });
  };

  const statesFor = (order: Order): Record<string, ItemState> => itemStates[order.id] ?? {};
  const setItemState = (order: Order, sku: string, state: ItemState) => {
    if (!canOperate) return;
    setItemStates((prev) => ({
      ...prev,
      [order.id]: { ...prev[order.id], [sku]: state },
    }));
  };

  const doneCount = selected
    ? selected.items.filter((it) => (statesFor(selected)[it.sku] ?? "todo") !== "todo").length
    : 0;
  const allDone = !!selected && doneCount === selected.items.length;
  const activeItem = selected ? (selected.items[activeIndex] ?? null) : null;
  const activeOptionId =
    selected && activeItem ? `picking-option-${selected.id}-${activeIndex}` : undefined;

  const applyActiveItemState = (state: ItemState, advance = false) => {
    if (!selected || !activeItem || !canOperate) return;
    setItemState(selected, activeItem.sku, state);
    if (advance) {
      setActiveIndex((i) => Math.min(i + 1, selected.items.length - 1));
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!selected) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, selected.items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if ((e.key === "Enter" || e.key === " ") && canOperate) {
      e.preventDefault();
      applyActiveItemState("confirmed", true);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">WMS 揀貨台</h1>
          <p className="mt-0.5 text-sm leading-[1.75] text-slate-500">
            任務來自已付款且已鎖定庫存的訂單。鍵盤操作：↑↓ 移動、Enter／空白確認。
          </p>
        </div>
        <Badge tone="amber">合成資料 mock</Badge>
      </div>

      {!canOperate && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-[1.75] text-amber-800">
          目前是唯讀角色：可以查看揀貨任務，但確認／異常回報／出貨按鈕已停用（元件層 RBAC）。
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <Card title={`揀貨任務佇列（${tasks.length}）`}>
          {tasks.length === 0 ? (
            <EmptyState
              title="目前沒有待揀貨任務"
              description="到訂單管理鎖定一筆已付款訂單的庫存，任務就會出現在這裡。"
            />
          ) : (
            <ul className="max-h-[280px] space-y-2 overflow-y-auto pr-1 lg:max-h-[560px]">
              {tasks.slice(0, 50).map((task) => {
                const done = task.items.filter(
                  (it) => (statesFor(task)[it.sku] ?? "todo") !== "todo",
                ).length;
                return (
                  <li key={task.id}>
                    <button
                      type="button"
                      data-testid="picking-task"
                      onClick={() => setSelectedId(task.id)}
                      className={cn(
                        "w-full rounded-xl border px-4 py-3 text-left transition-colors motion-reduce:transition-none",
                        selected?.id === task.id
                          ? "border-teal-500 bg-teal-50"
                          : "border-slate-200 bg-white hover:border-slate-300",
                      )}
                    >
                      <span className="flex items-center justify-between">
                        <span className="font-mono text-sm font-semibold">{task.code}</span>
                        <StatusBadge status={task.status} />
                      </span>
                      <span className="mt-1 block text-[13px] text-slate-500">
                        {task.warehouse}・{task.items.length} 個品項・已處理 {done}/
                        {task.items.length}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card
          title={selected ? `揀貨明細 — ${selected.code}` : "揀貨明細"}
          action={
            selected ? (
              <span className="text-[13px] text-slate-500">
                進度 {doneCount}/{selected.items.length}
              </span>
            ) : null
          }
        >
          {!selected ? (
            <EmptyState title="選擇左側任務開始揀貨" />
          ) : (
            <div className="space-y-4">
              <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                <div
                  className="h-full rounded-full bg-teal-500 transition-all motion-reduce:transition-none"
                  style={{ width: `${(doneCount / selected.items.length) * 100}%` }}
                />
              </div>

              <div
                role="toolbar"
                aria-label="揀貨品項操作"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 sm:px-4"
              >
                <p className="min-w-0 basis-full text-sm leading-[1.75] text-slate-700 sm:basis-0 sm:flex-1">
                  {activeItem ? (
                    <>
                      目前品項：
                      <span className="whitespace-nowrap font-mono font-semibold text-slate-900">
                        {activeItem.location}
                      </span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span className="font-medium">{activeItem.name}</span>
                    </>
                  ) : (
                    "請選擇品項"
                  )}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    disabled={!canOperate || !activeItem}
                    onClick={() => applyActiveItemState("confirmed", true)}
                    data-testid="confirm-item"
                    className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0"
                  >
                    確認
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!canOperate || !activeItem}
                    onClick={() => applyActiveItemState("shortage")}
                    className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0"
                  >
                    缺貨
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!canOperate || !activeItem}
                    onClick={() => applyActiveItemState("damaged")}
                    className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0"
                  >
                    破損
                  </Button>
                </div>
              </div>

              <div
                ref={listRef}
                tabIndex={0}
                role="listbox"
                aria-label="揀貨品項（可用方向鍵與 Enter 操作）"
                aria-activedescendant={activeOptionId}
                onKeyDown={onKeyDown}
                className="space-y-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                data-testid="picking-items"
              >
                {selected.items.map((item, idx) => {
                  const state = statesFor(selected)[item.sku] ?? "todo";
                  return (
                    <div
                      key={item.sku}
                      id={`picking-option-${selected.id}-${idx}`}
                      role="option"
                      aria-selected={idx === activeIndex}
                      onClick={() => setActiveIndex(idx)}
                      className={cn(
                        "flex cursor-pointer flex-wrap items-center gap-3 rounded-xl border px-3 py-3 sm:px-4",
                        idx === activeIndex ? "border-teal-500 bg-teal-50/60" : "border-slate-200",
                        state === "confirmed" && "opacity-70",
                      )}
                    >
                      <span className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg bg-slate-900 font-mono text-sm font-bold text-white">
                        {item.location}
                      </span>
                      <div className="min-w-0 flex-1 basis-36">
                        <p className="truncate text-sm font-medium text-slate-800">{item.name}</p>
                        <p className="text-xs text-slate-500">
                          {item.sku}・應揀數量{" "}
                          <span className="font-semibold text-slate-600">{item.qty}</span>
                        </p>
                      </div>
                      <Badge
                        tone={
                          state === "confirmed" ? "emerald" : state === "todo" ? "slate" : "rose"
                        }
                      >
                        {ITEM_STATE_LABEL[state]}
                      </Badge>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  disabled={!canOperate || !allDone || shipOrder.isPending}
                  onClick={() => shipOrder.mutate(selected.id)}
                  data-testid="ship-order"
                >
                  {shipOrder.isPending
                    ? "出貨中…"
                    : allDone
                      ? "完成揀貨並出貨"
                      : `尚有 ${selected.items.length - doneCount} 個品項未處理`}
                </Button>
                <p className="text-[13px] leading-[1.75] text-slate-500">
                  出貨走樂觀更新；開啟頂欄「模擬 API 失敗」可演失敗回滾，訂單會回到佇列。
                </p>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
