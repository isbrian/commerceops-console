"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, cn } from "@commerceops/ui";
import {
  DEMO_GUIDE_STEPS,
  readGuideState,
  writeGuideState,
  type DemoGuideState,
  type DemoGuideStepId,
} from "@/lib/demo-guide";
import { useAppStore } from "@/store/useAppStore";
import type { DemoGuideProps } from "@/components/DemoGuideMount";

const PANEL_ID = "demo-guide-panel";
const TITLE_ID = "demo-guide-title";

function isDesktopViewport(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
}

/**
 * 站內 Demo 導覽主體（透過 DemoGuideMount 動態 import 延後載入，不進 First Load JS）：
 * - 桌機（lg 以上）：右上浮動非模態面板，fixed 不推版面（零 CLS），不遮擋 toast 與 Web Vitals。
 * - 手機（lg 以下）：原生 <dialog>.showModal() 底部抽屜，內建焦點限制、Esc 與背景點擊關閉。
 * - 自動偵測：透過 useAppStore.subscribe 訂閱狀態變化，不輪詢。
 */
export default function DemoGuide({ triggerRef }: DemoGuideProps) {
  const pathname = usePathname();
  const open = useAppStore((s) => s.demoGuideOpen);
  const setOpen = useAppStore((s) => s.setDemoGuideOpen);

  const [guideState, setGuideState] = useState<DemoGuideState>(() => readGuideState());
  const guideStateRef = useRef<DemoGuideState>(guideState);
  const [isDesktop, setIsDesktop] = useState<boolean>(() => isDesktopViewport());
  const [desktopTop, setDesktopTop] = useState<number>(72);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const prevOpenRef = useRef(open);
  const suppressFocusOnAutoOpenRef = useRef(false);

  // 記錄導覽主體載入當下的角色與即時連線狀態，供自動偵測比對
  const initialRoleRef = useRef(useAppStore.getState().role);
  const hasConnectedRef = useRef(useAppStore.getState().realtimeState.status === "connected");
  const leftConnectedRef = useRef(false);

  /** 所有進度與 dismissed 變更皆在當下同步寫入 localStorage，避免關閉後立即 reload 遺失寫入。 */
  const updateGuideState = useCallback((updater: (prev: DemoGuideState) => DemoGuideState) => {
    const prev = guideStateRef.current;
    const next = updater(prev);
    if (next === prev) return;
    guideStateRef.current = next;
    writeGuideState(next);
    setGuideState(next);
  }, []);

  const markDone = useCallback(
    (stepId: DemoGuideStepId) => {
      updateGuideState((prev) =>
        prev.done.includes(stepId) ? prev : { ...prev, done: [...prev.done, stepId] },
      );
    },
    [updateGuideState],
  );

  const toggleStep = useCallback(
    (stepId: DemoGuideStepId) => {
      updateGuideState((prev) => {
        const exists = prev.done.includes(stepId);
        return {
          ...prev,
          done: exists ? prev.done.filter((id) => id !== stepId) : [...prev.done, stepId],
        };
      });
    },
    [updateGuideState],
  );

  const resetProgress = useCallback(() => {
    updateGuideState((prev) => (prev.done.length === 0 ? prev : { ...prev, done: [] }));
  }, [updateGuideState]);

  const markDismissed = useCallback(() => {
    updateGuideState((prev) => (prev.dismissed ? prev : { ...prev, dismissed: true }));
  }, [updateGuideState]);

  // 自動偵測：造訪 /design-system（改在 effect 內透過 updateGuideState 同步寫入 localStorage）
  useEffect(() => {
    if (pathname !== "/design-system") return;
    markDone("design-system");
  }, [pathname, markDone]);

  // 首次造訪（尚未 dismissed）自動開啟；桌機不搶焦點
  useEffect(() => {
    if (!guideState.dismissed && !useAppStore.getState().demoGuideOpen) {
      suppressFocusOnAutoOpenRef.current = true;
      setOpen(true);
    }
    // 僅在導覽主體首次掛載時檢查一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 監聽桌機 / 手機斷點切換，並依頂欄實際高度定位桌機浮動面板避免重疊
  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    const updateTop = () => {
      const header = triggerRef.current?.closest("header");
      if (header) {
        setDesktopTop(Math.ceil(header.getBoundingClientRect().bottom) + 8);
      }
    };
    const onChange = (e: MediaQueryListEvent) => {
      setIsDesktop(e.matches);
      if (e.matches) updateTop();
    };
    updateTop();
    mql.addEventListener("change", onChange);
    window.addEventListener("resize", updateTop);
    return () => {
      mql.removeEventListener("change", onChange);
      window.removeEventListener("resize", updateTop);
    };
  }, [triggerRef, open]);

  // 自動偵測（store 訂閱，不輪詢）：關閉即同步寫入 dismissed，以及即時接單、斷線重連、切角色、樂觀回滾
  useEffect(() => {
    return useAppStore.subscribe((state, prevState) => {
      if (prevState.demoGuideOpen && !state.demoGuideOpen) {
        markDismissed();
      }

      if (state.unreadCount > prevState.unreadCount) {
        markDone("realtime-order");
      }

      if (state.realtimeState.status !== prevState.realtimeState.status) {
        if (state.realtimeState.status === "connected") {
          if (leftConnectedRef.current) {
            markDone("realtime-reconnect");
          }
          hasConnectedRef.current = true;
        } else if (hasConnectedRef.current) {
          leftConnectedRef.current = true;
        }
      }

      if (state.role !== initialRoleRef.current) {
        markDone("rbac-role-switch");
      }

      if (state.rollbackCount > prevState.rollbackCount) {
        markDone("optimistic-rollback");
      }
    });
  }, [markDone, markDismissed]);

  // 開關狀態轉換：處理焦點移轉（dismissed 寫入已於上方 subscribe 同步完成）
  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;

    if (!wasOpen && open) {
      const shouldSuppressFocus = suppressFocusOnAutoOpenRef.current;
      suppressFocusOnAutoOpenRef.current = false;
      if (isDesktop && !shouldSuppressFocus) {
        headingRef.current?.focus();
      }
    } else if (wasOpen && !open) {
      triggerRef.current?.focus();
    }
  }, [open, isDesktop, triggerRef]);

  // 桌機模式：Esc 關閉並將焦點還給頂欄按鈕（若其他 modal dialog 開啟中則不攔截）
  useEffect(() => {
    if (!open || !isDesktop) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isDesktop, setOpen]);

  // 手機模式：原生 <dialog>.showModal() 提供焦點限制、Esc 關閉與背景 inert
  // ponytail: native: <dialog>.showModal() 實作行動版底部抽屜 | upgrade if: 需要手勢下滑關閉再改專用 drawer 元件
  useEffect(() => {
    if (isDesktop) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prevOverflow;
        if (dialog.open) dialog.close();
      };
    }

    if (dialog.open) {
      dialog.close();
    }
  }, [open, isDesktop]);

  const handleClose = useCallback(() => {
    setOpen(false);
  }, [setOpen]);

  const handleDialogClose = useCallback(() => {
    if (useAppStore.getState().demoGuideOpen) {
      setOpen(false);
    }
  }, [setOpen]);

  const doneCount = guideState.done.length;
  const totalCount = DEMO_GUIDE_STEPS.length;

  const panelBody = (
    <div className="flex max-h-full min-h-0 flex-1 flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5">
        <div className="min-w-0">
          <h2
            ref={headingRef}
            id={TITLE_ID}
            tabIndex={-1}
            className="text-sm font-semibold text-slate-900 focus:outline-none"
          >
            5 分鐘 Demo 導覽
          </h2>
          <p className="mt-0.5 text-xs text-slate-600" data-testid="demo-guide-progress">
            {doneCount}／{totalCount} 完成（含自動偵測與手動勾選）
          </p>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="關閉 Demo 導覽"
          data-testid="demo-guide-close"
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 lg:min-h-8 lg:min-w-8"
        >
          <span aria-hidden>✕</span>
        </button>
      </div>

      <ol className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {DEMO_GUIDE_STEPS.map((step, index) => {
          const isDone = guideState.done.includes(step.id);
          const stepHref = "href" in step ? step.href : undefined;
          const isExternal = "external" in step && step.external;
          const isCurrentRoute = !isExternal && stepHref !== undefined && pathname === stepHref;
          const checkboxId = `demo-guide-step-${step.id}`;

          return (
            <li
              key={step.id}
              data-testid={`demo-step-${step.id}`}
              className={cn(
                "rounded-lg border p-2.5 transition-colors motion-reduce:transition-none",
                isDone ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50",
              )}
            >
              <div className="flex items-start gap-2.5">
                <input
                  id={checkboxId}
                  type="checkbox"
                  checked={isDone}
                  onChange={() => toggleStep(step.id)}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded accent-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <label
                      htmlFor={checkboxId}
                      className={cn(
                        "cursor-pointer text-sm font-medium",
                        isDone ? "text-emerald-900" : "text-slate-900",
                      )}
                    >
                      {index + 1}. {step.title}
                    </label>
                    {isDone ? (
                      <Badge tone="emerald">
                        <span aria-hidden>✓</span>
                        <span>已完成</span>
                      </Badge>
                    ) : step.autoDetect ? (
                      <Badge tone="slate">自動偵測</Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs leading-[1.75] text-slate-600">{step.description}</p>
                  {stepHref ? (
                    <div className="mt-1.5">
                      {isExternal ? (
                        <a
                          href={stepHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 underline hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                        >
                          帶我去（新分頁）
                          <span aria-hidden>↗</span>
                        </a>
                      ) : isCurrentRoute ? (
                        <span className="text-xs font-medium text-slate-500">已在目前頁面</span>
                      ) : (
                        <Link
                          href={stepHref}
                          onClick={() => {
                            if (!isDesktop) setOpen(false);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 underline hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                        >
                          帶我去
                          <span aria-hidden>→</span>
                        </Link>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5">
        <span className="text-xs text-slate-500">進度自動保存於本機瀏覽器</span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={resetProgress}
          disabled={doneCount === 0}
          data-testid="demo-guide-reset"
        >
          重設進度
        </Button>
      </div>
    </div>
  );

  if (isDesktop) {
    if (!open) return null;
    return (
      <section
        id={PANEL_ID}
        role="region"
        aria-labelledby={TITLE_ID}
        data-testid="demo-guide-panel"
        style={{ top: desktopTop, maxHeight: `calc(100dvh - ${desktopTop + 96}px)` }}
        className="fixed right-4 z-40 flex w-[360px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-800 shadow-xl"
      >
        {panelBody}
      </section>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      id={PANEL_ID}
      aria-labelledby={TITLE_ID}
      data-testid="demo-guide-panel"
      onClose={handleDialogClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) handleClose();
      }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[82dvh] w-full max-w-none overflow-hidden rounded-t-2xl border-0 border-t border-slate-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-900/50 motion-reduce:transition-none"
    >
      <div className="flex max-h-[82dvh] flex-col">{panelBody}</div>
    </dialog>
  );
}
