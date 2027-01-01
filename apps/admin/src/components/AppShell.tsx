"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Badge, Button, Select, ToastViewport, cn } from "@commerceops/ui";
import { realtime } from "@commerceops/api-client";
import {
  can,
  permissionForPath,
  ROLE_HOME,
  ROLE_LABEL,
  type Permission,
  type Role,
} from "@/lib/rbac";
import { useAppStore } from "@/store/useAppStore";
import { STOREFRONT_URL } from "@/lib/site-config";
import { WebVitalsMount } from "@/components/WebVitalsMount";
import { DemoGuideMount } from "@/components/DemoGuideMount";

const NAV: Array<{ href: string; label: string; icon: string; permission: Permission }> = [
  { href: "/", label: "儀表板", icon: "▦", permission: "dashboard:view" },
  { href: "/orders", label: "訂單管理", icon: "▤", permission: "orders:view" },
  { href: "/products", label: "商品管理", icon: "▧", permission: "products:view" },
  { href: "/picking", label: "WMS 揀貨台", icon: "▥", permission: "picking:view" },
];

/** 依目標時間戳每秒更新剩餘秒數（不自行累加），無目標或卸載時清除計時器。 */
function useCountdownSeconds(targetAt: number | null): number {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (targetAt === null) return () => {};
      const id = setInterval(onStoreChange, 1000);
      return () => clearInterval(id);
    },
    [targetAt],
  );
  const getSnapshot = useCallback(
    () => (targetAt === null ? 0 : Math.max(0, Math.ceil((targetAt - Date.now()) / 1000))),
    [targetAt],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => 0);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const role = useAppStore((s) => s.role);
  const setRole = useAppStore((s) => s.setRole);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const mobileNavOpen = useAppStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useAppStore((s) => s.setMobileNavOpen);
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const realtimeState = useAppStore((s) => s.realtimeState);
  const simulateFailure = useAppStore((s) => s.simulateFailure);
  const setSimulateFailure = useAppStore((s) => s.setSimulateFailure);
  const unreadCount = useAppStore((s) => s.unreadCount);
  const clearUnread = useAppStore((s) => s.clearUnread);
  const demoGuideOpen = useAppStore((s) => s.demoGuideOpen);
  const setDemoGuideOpen = useAppStore((s) => s.setDemoGuideOpen);

  const [simControlsOpen, setSimControlsOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const demoGuideTriggerRef = useRef<HTMLButtonElement>(null);
  const prevMobileNavOpenRef = useRef(false);

  // 路由層 RBAC：無權限存取目前路徑時導向 ROLE_HOME，先驗證目標頁權限避免無限 replace 迴圈
  useEffect(() => {
    const needed = permissionForPath(pathname);
    if (!needed || can(role, needed)) return;
    const home = ROLE_HOME[role];
    const homePermission = permissionForPath(home);
    if (home !== pathname && (!homePermission || can(role, homePermission))) {
      router.replace(home);
    }
  }, [pathname, role, router]);

  // 換頁時自動關閉手機抽屜
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname, setMobileNavOpen]);

  // 視窗放大至桌機斷點（lg）時自動關閉手機抽屜，避免殘留背景捲動鎖定
  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMobileNavOpen(false);
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [setMobileNavOpen]);

  // ponytail: native: <dialog>.showModal() 提供焦點限制、Esc 關閉與背景 inert | upgrade if: 需要複雜手勢拖曳抽屜再改專用 drawer 元件
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (mobileNavOpen) {
      prevMobileNavOpenRef.current = true;
      if (!dialog.open) dialog.showModal();
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }

    if (dialog.open) {
      dialog.close();
    }
    if (prevMobileNavOpenRef.current) {
      prevMobileNavOpenRef.current = false;
      hamburgerRef.current?.focus();
    }
  }, [mobileNavOpen]);

  const handleDialogClose = () => {
    if (useAppStore.getState().mobileNavOpen) {
      setMobileNavOpen(false);
    }
    if (prevMobileNavOpenRef.current) {
      prevMobileNavOpenRef.current = false;
      hamburgerRef.current?.focus();
    }
  };

  const connected = realtimeState.status === "connected";
  const reconnecting = realtimeState.status === "reconnecting";
  const secondsLeft = useCountdownSeconds(reconnecting ? realtimeState.nextRetryAt : null);
  const statusLabel = connected ? "已連線" : reconnecting ? "重連中" : "已斷線";
  const visibleNav = NAV.filter((item) => can(role, item.permission));

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* 桌機深色側欄（lg 以上顯示） */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col bg-sidebar text-slate-200 transition-all motion-reduce:transition-none lg:flex",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div className="flex items-center gap-2.5 px-4 py-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500 text-base font-bold text-white">
            C
          </span>
          {!collapsed && (
            <div className="leading-tight">
              <p className="text-[15px] font-semibold text-white">CommerceOps</p>
              <p className="text-xs text-slate-400">電商營運中台</p>
            </div>
          )}
        </div>
        <nav className="flex-1 space-y-1 px-3" aria-label="主選單">
          {visibleNav.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => item.href === "/orders" && clearUnread()}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors motion-reduce:transition-none",
                  active ? "bg-accent font-medium text-white" : "text-slate-300 hover:bg-slate-800",
                )}
              >
                <span aria-hidden>{item.icon}</span>
                {!collapsed && <span className="flex-1">{item.label}</span>}
                {!collapsed && item.href === "/orders" && unreadCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-2 border-t border-slate-800 px-3 py-3 text-xs text-sidebar-muted">
          <Link
            href="/design-system"
            aria-label={collapsed ? "Design System" : undefined}
            title={collapsed ? "Design System" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 motion-reduce:transition-none",
              pathname === "/design-system"
                ? "bg-accent text-white"
                : "text-slate-300 hover:bg-slate-800 hover:text-white",
            )}
          >
            <span aria-hidden>◈</span>
            {!collapsed && <span>Design System</span>}
          </Link>
          <a
            href={STOREFRONT_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={collapsed ? "前台 Storefront（新分頁開啟）" : undefined}
            title={collapsed ? "前台 Storefront（新分頁開啟）" : undefined}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 motion-reduce:transition-none"
          >
            <span aria-hidden>◇</span>
            {!collapsed && (
              <span className="inline-flex items-center gap-1">
                <span>前台 Storefront</span>
                <span aria-hidden>↗</span>
                <span className="sr-only">（新分頁開啟）</span>
              </span>
            )}
          </a>
          {!collapsed && (
            <div className="space-y-2 px-1 pt-1">
              <Badge tone="amber">展示專案・合成資料 mock</Badge>
              <p className="leading-[1.75]">所有訂單、金額與即時推播皆為模擬，不連真實系統。</p>
            </div>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            className="px-1 text-sidebar-muted hover:text-white"
            aria-label={collapsed ? "展開側欄" : "收合側欄"}
            aria-expanded={!collapsed}
          >
            {collapsed ? "»" : "« 收合"}
          </button>
        </div>
      </aside>

      {/* 手機 off-canvas 抽屜（原生 dialog showModal：焦點限制 / Esc 關閉 / 背景 inert） */}
      <dialog
        ref={dialogRef}
        id="mobile-nav-dialog"
        aria-labelledby="mobile-nav-title"
        onClose={handleDialogClose}
        onClick={(e) => {
          if (e.target === dialogRef.current) setMobileNavOpen(false);
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] border-0 bg-sidebar p-0 text-slate-200 shadow-2xl backdrop:bg-slate-900/50 motion-reduce:transition-none lg:hidden"
      >
        <div className="flex h-full w-full flex-col">
          <h2 id="mobile-nav-title" className="sr-only">
            主選單
          </h2>
          <div className="flex items-center justify-between gap-2.5 border-b border-slate-800 px-4 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500 text-base font-bold text-white">
                C
              </span>
              <div className="leading-tight">
                <p className="text-[15px] font-semibold text-white">CommerceOps</p>
                <p className="text-xs text-slate-400">電商營運中台</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="關閉主選單"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              ✕
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="行動版主選單">
            {visibleNav.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    if (item.href === "/orders") clearUnread();
                    setMobileNavOpen(false);
                  }}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors motion-reduce:transition-none",
                    active
                      ? "bg-accent font-medium text-white"
                      : "text-slate-200 hover:bg-slate-800",
                  )}
                >
                  <span aria-hidden>{item.icon}</span>
                  <span className="flex-1">{item.label}</span>
                  {item.href === "/orders" && unreadCount > 0 && (
                    <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-slate-800 px-4 py-4 text-xs text-sidebar-muted">
            <Link
              href="/design-system"
              onClick={() => setMobileNavOpen(false)}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 motion-reduce:transition-none",
                pathname === "/design-system"
                  ? "bg-accent font-medium text-white"
                  : "text-slate-200 hover:bg-slate-800",
              )}
            >
              <span aria-hidden>◈</span>
              <span>Design System</span>
            </Link>
            <a
              href={STOREFRONT_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileNavOpen(false)}
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-200 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 motion-reduce:transition-none"
            >
              <span aria-hidden>◇</span>
              <span className="inline-flex items-center gap-1">
                <span>前台 Storefront</span>
                <span aria-hidden>↗</span>
                <span className="sr-only">（新分頁開啟）</span>
              </span>
            </a>
            <Badge tone="amber">展示專案・合成資料 mock</Badge>
            <p className="leading-[1.75]">所有訂單、金額與即時推播皆為模擬，不連真實系統。</p>
          </div>
        </div>
      </dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* 頂欄：手機保留漢堡、連線狀態與角色切換；模擬控制收合於可展開區塊 */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur sm:px-5 lg:gap-x-4 lg:py-3">
          <div className="order-1 flex items-center gap-2 text-sm">
            <button
              ref={hamburgerRef}
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="開啟主選單"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-nav-dialog"
              data-testid="mobile-nav-toggle"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 lg:hidden"
            >
              <span aria-hidden className="text-lg leading-none">
                ☰
              </span>
            </button>
            <span
              className={cn(
                "h-2.5 w-2.5 shrink-0 rounded-full",
                connected ? "bg-emerald-500" : reconnecting ? "bg-amber-400" : "bg-rose-500",
              )}
              aria-hidden
            />
            <span className="text-slate-600" data-testid="realtime-status">
              <span className="hidden sm:inline">即時推播（mock WS）：</span>
              <span aria-live="polite" aria-atomic="true">
                {statusLabel}
              </span>
              {reconnecting && (
                <span>
                  （第 {realtimeState.attempt} 次，{secondsLeft} 秒後）
                </span>
              )}
            </span>
          </div>

          <div
            id="sim-controls-panel"
            className={cn(
              "order-3 w-full flex-wrap items-center gap-2 border-t border-slate-100 pt-2 lg:order-2 lg:flex lg:w-auto lg:border-t-0 lg:pt-0",
              simControlsOpen ? "flex" : "hidden lg:flex",
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={!connected}
                onClick={() => realtime.pushNow()}
                className="min-h-11 lg:min-h-0"
              >
                立即模擬新訂單
              </Button>
              {connected ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => realtime.simulateDisconnect()}
                  className="min-h-11 lg:min-h-0"
                >
                  模擬斷線
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => realtime.reconnect()}
                  className="min-h-11 lg:min-h-0"
                >
                  立即重連
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={!connected}
                onClick={() => realtime.simulateOutage(10_000)}
                className="min-h-11 lg:min-h-0"
              >
                模擬斷線 10 秒（補送示範）
              </Button>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={simulateFailure}
                onChange={(e) => setSimulateFailure(e.target.checked)}
                className="h-4 w-4 accent-rose-600"
              />
              模擬 API 失敗（演回滾）
            </label>
          </div>

          <div className="order-2 ml-auto flex items-center gap-2 lg:order-3">
            <button
              ref={demoGuideTriggerRef}
              type="button"
              onClick={() => setDemoGuideOpen(!demoGuideOpen)}
              aria-label="Demo 導覽"
              aria-expanded={demoGuideOpen}
              aria-controls="demo-guide-panel"
              data-testid="demo-guide-toggle"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 lg:min-h-9 lg:min-w-0 lg:px-3"
            >
              <span className="sm:hidden">導覽</span>
              <span className="hidden sm:inline">Demo 導覽</span>
            </button>
            <button
              type="button"
              onClick={() => setSimControlsOpen((v) => !v)}
              aria-expanded={simControlsOpen}
              aria-controls="sim-controls-panel"
              data-testid="sim-controls-toggle"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 lg:hidden"
            >
              模擬 {simControlsOpen ? "▴" : "▾"}
            </button>
            <label htmlFor="role-switch" className="sr-only text-sm text-slate-500 sm:not-sr-only">
              角色
            </label>
            <Select
              id="role-switch"
              data-testid="role-switch"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="min-h-11 min-w-[72px] lg:min-h-9"
            >
              {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 sm:px-5 sm:py-6">
          {children}
        </main>
        <footer className="px-4 pb-20 text-center text-xs leading-[1.75] text-slate-500 sm:px-5">
          CommerceOps Console — 前端架構展示專案（Monorepo / Next.js / React Query /
          Zustand），資料全為合成 mock。
        </footer>
      </div>

      <DemoGuideMount triggerRef={demoGuideTriggerRef} />
      <WebVitalsMount leftOffsetClass={collapsed ? "left-4 lg:left-20" : "left-4 lg:left-64"} />
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
