import { create } from "zustand";
import type { ToastItem } from "@commerceops/ui";
import type { RealtimeConnectionState } from "@commerceops/api-client";
import type { Role } from "@/lib/rbac";

/**
 * Zustand 只管 client state：角色、側欄、toast、模擬開關、連線狀態。
 * Server state（訂單/KPI）一律走 React Query，篩選狀態走 URL——
 * 三種狀態不混在一起，是這個專案的狀態分工原則（見 docs/adr/0002）。
 */
interface AppState {
  role: Role;
  setRole: (role: Role) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  toggleMobileNav: () => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: number) => void;
  simulateFailure: boolean;
  setSimulateFailure: (v: boolean) => void;
  realtimeState: RealtimeConnectionState;
  setRealtimeState: (s: RealtimeConnectionState) => void;
  unreadCount: number;
  bumpUnread: (count?: number) => void;
  clearUnread: () => void;
  demoGuideOpen: boolean;
  setDemoGuideOpen: (open: boolean) => void;
  rollbackCount: number;
  bumpRollback: () => void;
}

let toastSeq = 0;

export const useAppStore = create<AppState>((set) => ({
  role: "ops",
  setRole: (role) => set({ role }),
  sidebarCollapsed: false,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  mobileNavOpen: false,
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
  toggleMobileNav: () => set((s) => ({ mobileNavOpen: !s.mobileNavOpen })),
  toasts: [],
  pushToast: (toast) => {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  simulateFailure: false,
  setSimulateFailure: (simulateFailure) => set({ simulateFailure }),
  realtimeState: { status: "disconnected", attempt: 0, nextRetryAt: null },
  setRealtimeState: (realtimeState) => set({ realtimeState }),
  unreadCount: 0,
  bumpUnread: (count = 1) => set((s) => ({ unreadCount: s.unreadCount + count })),
  clearUnread: () => set({ unreadCount: 0 }),
  demoGuideOpen: false,
  setDemoGuideOpen: (demoGuideOpen) => set({ demoGuideOpen }),
  rollbackCount: 0,
  bumpRollback: () => set((s) => ({ rollbackCount: s.rollbackCount + 1 })),
}));
