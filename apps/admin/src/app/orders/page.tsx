"use client";

import {
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Select,
  Skeleton,
  tableHeaderClass,
  tableRowClass,
} from "@commerceops/ui";
import {
  filterOrders,
  ORDER_STATUS_LABEL,
  type Order,
  type OrderStatus,
} from "@commerceops/api-client";
import { Can } from "@/components/Can";
import { StatusBadge } from "@/components/StatusBadge";
import { maskMoney, maskPhone } from "@/lib/rbac";
import { formatDateTime, useLockInventory, useOrders } from "@/lib/queries";
import { useAppStore } from "@/store/useAppStore";

const COLUMNS = "lg:grid-cols-[100px_minmax(110px,1.2fr)_72px_100px_96px_76px_110px]";
const DESKTOP_ROW_HEIGHT = 52;
const MOBILE_ROW_HEIGHT = 84;

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(true);
  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktop(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return isDesktop;
}

function OrdersListHeader({ asGrid = false }: { asGrid?: boolean }) {
  const rowProps = asGrid ? { role: "row" as const, "aria-rowindex": 1 } : {};
  const colProps = asGrid ? { role: "columnheader" as const } : {};
  return (
    <>
      <div {...rowProps} className={`${tableHeaderClass} ${COLUMNS} hidden h-11 lg:grid`}>
        <span {...colProps}>訂單編號</span>
        <span {...colProps}>客戶</span>
        <span {...colProps}>通路</span>
        <span {...colProps}>金額</span>
        <span {...colProps}>狀態</span>
        <span {...colProps}>庫存</span>
        <span {...colProps}>下單時間</span>
      </div>
      <div
        {...rowProps}
        className="flex h-11 items-center justify-between border-b border-slate-200 bg-slate-50 px-4 text-xs font-semibold text-slate-500 lg:hidden"
      >
        <span {...colProps}>訂單清單（點選查看詳情）</span>
        <span {...colProps}>金額／狀態</span>
      </div>
    </>
  );
}

function OrdersListSkeleton() {
  return (
    <div className="h-[560px] overflow-hidden p-4" aria-busy="true">
      <div className="hidden space-y-2 lg:block">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
          <Skeleton key={i} className="h-11" />
        ))}
      </div>
      <div className="space-y-2 lg:hidden">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-[76px]" />
        ))}
      </div>
    </div>
  );
}

function OrdersContent() {
  const role = useAppStore((s) => s.role);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isDesktop = useIsDesktop();

  // 篩選狀態存 URL：可分享連結、可回上一頁（狀態分工見 ADR-0002）
  const status = (searchParams.get("status") ?? "all") as OrderStatus | "all";
  const urlKeyword = searchParams.get("q") ?? "";

  // 搜尋輸入改用本地 state + useDeferredValue，避免每鍵 router.replace 打斷中文 IME 組字與觸發 RSC 請求
  const [inputValue, setInputValue] = useState(urlKeyword);
  const deferredKeyword = useDeferredValue(inputValue);
  const isComposingRef = useRef(false);
  const lastSyncedUrlQRef = useRef(urlKeyword);

  useEffect(() => {
    if (urlKeyword !== lastSyncedUrlQRef.current) {
      lastSyncedUrlQRef.current = urlKeyword;
      if (!isComposingRef.current) {
        setInputValue(urlKeyword);
      }
    }
  }, [urlKeyword]);

  const syncKeywordToUrl = useCallback(
    (nextQ: string) => {
      const params = new URLSearchParams(window.location.search);
      if (nextQ) params.set("q", nextQ);
      else params.delete("q");
      const nextUrl = `${pathname}${params.size ? `?${params.toString()}` : ""}`;
      lastSyncedUrlQRef.current = nextQ;
      // ponytail: native: window.history.replaceState 同步 URL q 不觸發 RSC 請求 | upgrade if: 需要觸發 server component 重新取數再改用 router.replace
      window.history.replaceState(window.history.state, "", nextUrl);
    },
    [pathname],
  );

  const updateStatus = (nextStatus: string) => {
    const params = new URLSearchParams(window.location.search);
    if (nextStatus === "all") params.delete("status");
    else params.set("status", nextStatus);
    if (inputValue) params.set("q", inputValue);
    else params.delete("q");
    router.replace(`${pathname}${params.size ? `?${params.toString()}` : ""}`, { scroll: false });
  };

  const { data: orders, isLoading } = useOrders();
  const filtered = useMemo(
    () => (orders ? filterOrders(orders, { status, keyword: deferredKeyword }) : []),
    [orders, status, deferredKeyword],
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(
    () => orders?.find((o) => o.id === selectedId) ?? null,
    [orders, selectedId],
  );

  const rowHeight = isDesktop ? DESKTOP_ROW_HEIGHT : MOBILE_ROW_HEIGHT;
  const scrollRef = useRef<HTMLDivElement>(null);
  const triggerElRef = useRef<HTMLElement | null>(null);
  const lastOpenedOrderIdRef = useRef<string | null>(null);

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual 尚無相容寫法；本專案未啟用 React Compiler，就算啟用編譯器也會自動跳過此元件
  const virtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 12,
  });

  // 斷點切換時重新量測列高，避免卡片列與表格列切換後產生重疊或空白
  useEffect(() => {
    virtualizer.measure();
  }, [rowHeight, virtualizer]);

  const openOrder = useCallback((orderId: string, triggerEl: HTMLElement | null) => {
    triggerElRef.current = triggerEl;
    lastOpenedOrderIdRef.current = orderId;
    setSelectedId(orderId);
  }, []);

  const restoreFocusAfterClose = useCallback(() => {
    const triggerEl = triggerElRef.current;
    if (triggerEl && triggerEl.isConnected) {
      triggerEl.focus();
      return;
    }
    const lastId = lastOpenedOrderIdRef.current;
    if (lastId && scrollRef.current) {
      const rowEl = scrollRef.current.querySelector<HTMLElement>(
        `[data-testid="order-row"][data-order-id="${CSS.escape(lastId)}"]`,
      );
      if (rowEl) {
        rowEl.focus();
        return;
      }
    }
    scrollRef.current?.focus();
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setSelectedId(null);
    restoreFocusAfterClose();
  }, [restoreFocusAfterClose]);

  const showGrid = !isLoading && filtered.length > 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Select
          aria-label="訂單狀態篩選"
          data-testid="status-filter"
          value={status}
          onChange={(e) => updateStatus(e.target.value)}
          className="min-h-11 lg:min-h-9"
        >
          <option value="all">全部狀態</option>
          {(Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABEL[s]}
            </option>
          ))}
        </Select>
        <Input
          aria-label="關鍵字搜尋"
          placeholder="搜尋訂單編號／客戶／電話／商品…"
          value={inputValue}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={(e) => {
            isComposingRef.current = false;
            const next = e.currentTarget.value;
            setInputValue(next);
            syncKeywordToUrl(next);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setInputValue(next);
            if (!isComposingRef.current) {
              syncKeywordToUrl(next);
            }
          }}
          className="min-h-11 min-w-0 flex-1 sm:w-72 sm:flex-none lg:min-h-9"
        />
        <span className="w-full text-sm text-slate-500 sm:w-auto" data-testid="filtered-count">
          篩選結果 {filtered.length.toLocaleString("zh-TW")} 筆
        </span>
      </div>

      <div
        role={showGrid ? "grid" : undefined}
        aria-label={showGrid ? "訂單列表" : undefined}
        aria-rowcount={showGrid ? filtered.length + 1 : undefined}
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      >
        <div role={showGrid ? "rowgroup" : undefined}>
          <OrdersListHeader asGrid={showGrid} />
        </div>
        {/* 載入骨架保留與虛擬捲動區相同高度，避免資料載入後容器長高造成 CLS */}
        {isLoading ? (
          <OrdersListSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState title="沒有符合條件的訂單" description="換個狀態或關鍵字試試。" />
        ) : (
          <div
            ref={scrollRef}
            role="rowgroup"
            tabIndex={-1}
            className="h-[560px] overflow-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500"
            data-testid="orders-scroll"
          >
            <div role="none" style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
              {virtualizer.getVirtualItems().map((row) => {
                const order = filtered[row.index]!;
                const handleRowKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openOrder(order.id, e.currentTarget);
                  }
                };

                if (!isDesktop) {
                  return (
                    <div
                      key={order.id}
                      data-testid="order-row"
                      data-order-id={order.id}
                      role="row"
                      aria-rowindex={row.index + 2}
                      tabIndex={0}
                      onClick={(e) => openOrder(order.id, e.currentTarget)}
                      onKeyDown={handleRowKeyDown}
                      className={`absolute left-0 top-0 flex w-full cursor-pointer items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-sm text-slate-700 hover:bg-teal-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 ${selectedId === order.id ? "bg-teal-50" : ""}`}
                      style={{ height: MOBILE_ROW_HEIGHT, transform: `translateY(${row.start}px)` }}
                    >
                      <span role="gridcell" className="min-w-0 flex-1">
                        <span className="block font-mono font-semibold text-slate-800">
                          {order.code}
                        </span>
                        <span className="mt-1 block truncate text-slate-600">
                          {order.customer}・{order.channel}
                        </span>
                      </span>
                      <span role="gridcell" className="flex shrink-0 flex-col items-end gap-1.5">
                        <StatusBadge status={order.status} />
                        <span className="font-semibold tabular-nums text-slate-900">
                          {maskMoney(role, order.total)}
                        </span>
                      </span>
                    </div>
                  );
                }

                return (
                  <div
                    key={order.id}
                    data-testid="order-row"
                    data-order-id={order.id}
                    role="row"
                    aria-rowindex={row.index + 2}
                    tabIndex={0}
                    onClick={(e) => openOrder(order.id, e.currentTarget)}
                    onKeyDown={handleRowKeyDown}
                    className={`${tableRowClass} ${COLUMNS} absolute left-0 top-0 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 ${selectedId === order.id ? "bg-teal-50" : ""}`}
                    style={{ height: DESKTOP_ROW_HEIGHT, transform: `translateY(${row.start}px)` }}
                  >
                    <span role="gridcell" className="font-mono font-medium text-slate-800">
                      {order.code}
                    </span>
                    <span role="gridcell" className="min-w-0">
                      <span className="block truncate font-medium text-slate-700">
                        {order.customer}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {maskPhone(role, order.phone)}
                      </span>
                    </span>
                    <span role="gridcell">{order.channel}</span>
                    <span role="gridcell" className="font-medium tabular-nums">
                      {maskMoney(role, order.total)}
                    </span>
                    <span role="gridcell">
                      <StatusBadge status={order.status} />
                    </span>
                    <span role="gridcell">
                      {order.inventoryLocked ? (
                        <Badge tone="emerald">已鎖定</Badge>
                      ) : (
                        <Badge tone="slate">未鎖定</Badge>
                      )}
                    </span>
                    <span role="gridcell" className="text-slate-500">
                      {formatDateTime(order.createdAt)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {selected && <OrderDrawer order={selected} onClose={handleCloseDrawer} />}
    </div>
  );
}

function OrderDrawer({ order, onClose }: { order: Order; onClose: () => void }) {
  const role = useAppStore((s) => s.role);
  const lockInventory = useLockInventory();
  const canLock = !order.inventoryLocked && (order.status === "paid" || order.status === "pending");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closedRef = useRef(false);

  // 三種關法（Esc、✕、點背景）統一經由原生 <dialog> 的 close 事件收尾，
  // 確保在背景解除 inert 之後才執行 onClose() 與焦點還原。
  const handleNativeClose = () => {
    if (closedRef.current || dialogRef.current?.open) return;
    closedRef.current = true;
    onClose();
  };

  const requestClose = () => {
    const dialog = dialogRef.current;
    if (dialog?.open) {
      dialog.close();
    } else {
      handleNativeClose();
    }
  };

  // ponytail: native: <dialog>.showModal() 提供焦點限制、Esc 關閉與背景 inert | upgrade if: 需要複雜手勢拖曳抽屜再改專用 drawer 元件
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    closedRef.current = false;
    if (!dialog.open) dialog.showModal();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      closedRef.current = true;
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="order-drawer-title"
      onClose={handleNativeClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) requestClose();
      }}
      className="my-0 ml-auto mr-0 h-dvh max-h-none w-full max-w-md border-0 bg-white p-0 shadow-2xl backdrop:bg-slate-900/40 motion-reduce:transition-none"
    >
      <div className="flex h-full w-full flex-col">
        <header className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2 id="order-drawer-title" className="font-mono text-lg font-bold text-slate-900">
              <span className="sr-only">訂單 </span>
              {order.code}
              <span className="sr-only"> 詳情</span>
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {order.customer}・{maskPhone(role, order.phone)}・{order.channel}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="關閉"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            ✕
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={order.status} />
            {order.inventoryLocked ? (
              <Badge tone="emerald">庫存已鎖定</Badge>
            ) : (
              <Badge tone="slate">庫存未鎖定</Badge>
            )}
            <Badge tone="blue">{order.warehouse}</Badge>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-800">訂購品項</h3>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {order.items.map((it) => (
                <li key={it.sku} className="px-4 py-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 font-medium text-slate-700">{it.name}</span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {maskMoney(role, it.price * it.qty)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {it.sku}・儲位 {it.location}・數量 {it.qty}・可用庫存 {it.stock}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between text-sm">
              <span className="text-slate-500">訂單總額</span>
              <span className="text-base font-bold tabular-nums">
                {maskMoney(role, order.total)}
              </span>
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 px-4 py-3 text-[13px] leading-[1.75] text-slate-500">
            鎖定庫存走樂觀更新：畫面先變、API 在背景確認；若頂欄開啟「模擬 API
            失敗」，會看到失敗後自動回滾並跳出錯誤通知。
          </div>
        </div>

        <footer className="border-t border-slate-100 px-6 py-4">
          <Can
            permission="orders:lock"
            fallback={
              <p className="text-sm leading-[1.75] text-slate-500">
                目前角色沒有鎖定庫存的權限（元件層 RBAC）。
              </p>
            }
          >
            <Button
              className="w-full"
              disabled={!canLock || lockInventory.isPending}
              onClick={() => lockInventory.mutate(order.id)}
              data-testid="lock-inventory"
            >
              {order.inventoryLocked
                ? "庫存已鎖定"
                : lockInventory.isPending
                  ? "鎖定中…"
                  : canLock
                    ? "鎖定庫存（樂觀更新）"
                    : "此狀態不可鎖定庫存"}
            </Button>
          </Can>
        </footer>
      </div>
    </dialog>
  );
}

/**
 * Suspense fallback 與最終版面同構（篩選列/表格卡同高）：
 * 頁首移出 Suspense 邊界外，確保伺服器端 HTML 即為最終 LCP 節點；
 * fallback 僅負責篩選列與列表框架，保留與最終版面一致的高度避免 CLS。
 */
function OrdersFallback() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="flex flex-wrap items-center gap-3">
        <Select
          aria-label="訂單狀態篩選"
          disabled
          defaultValue="all"
          className="min-h-11 lg:min-h-9"
        >
          <option value="all">全部狀態</option>
          {(Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABEL[s]}
            </option>
          ))}
        </Select>
        <Input
          aria-label="關鍵字搜尋"
          placeholder="搜尋訂單編號／客戶／電話／商品…"
          disabled
          className="min-h-11 min-w-0 flex-1 sm:w-72 sm:flex-none lg:min-h-9"
        />
        <span className="w-full text-sm text-slate-500 sm:w-auto">篩選結果 載入中…</span>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <OrdersListHeader />
        <OrdersListSkeleton />
      </div>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">訂單管理</h1>
          <p className="mt-0.5 text-sm leading-[1.75] text-slate-500">
            10,000 筆合成訂單，虛擬捲動只 render 可視列；篩選條件同步在網址列。
          </p>
        </div>
        <Badge tone="amber">合成資料 mock</Badge>
      </div>
      <Suspense fallback={<OrdersFallback />}>
        <OrdersContent />
      </Suspense>
    </div>
  );
}
