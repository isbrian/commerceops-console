import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  mockApi,
  optimisticLockInventory,
  optimisticShipOrder,
  type Order,
  type Product,
} from "@commerceops/api-client";
import {
  collectOptimisticChanges,
  restoreOptimisticChanges,
  type OptimisticOrderChange,
} from "@/lib/optimistic-rollback";
import { useAppStore } from "@/store/useAppStore";

/**
 * React Query 管所有 server state。
 * 快取鍵：['orders'] 是單一資料集，KPI/揀貨佇列都用 select 從同一份快取衍生，
 * 即時事件只要寫入這一份快取，儀表板、訂單列表、揀貨台會同步更新，不會各一份狀態打架。
 */
export const ORDERS_KEY = ["orders"] as const;

export function useOrders() {
  return useQuery({
    queryKey: ORDERS_KEY,
    queryFn: () => mockApi.fetchOrders(),
    staleTime: 30_000,
  });
}

function useOptimisticOrderMutation(
  mutationFn: (orderId: string, simulateFailure: boolean) => Promise<Order>,
  optimistic: (orders: Order[], orderId: string) => Order[],
  messages: { success: string; error: string },
) {
  const queryClient = useQueryClient();
  const pushToast = useAppStore((s) => s.pushToast);
  const simulateFailure = useAppStore((s) => s.simulateFailure);

  return useMutation({
    mutationFn: (orderId: string) => mutationFn(orderId, simulateFailure),
    onMutate: async (orderId) => {
      await queryClient.cancelQueries({ queryKey: ORDERS_KEY });
      const before = queryClient.getQueryData<Order[]>(ORDERS_KEY);
      if (!before) {
        return { changes: new Map<string, OptimisticOrderChange>() };
      }
      const after = optimistic(before, orderId);
      queryClient.setQueryData<Order[]>(ORDERS_KEY, after);
      return { changes: collectOptimisticChanges(before, after) };
    },
    onError: (error, _orderId, context) => {
      // 失敗回滾：僅局部還原這次 mutation 改動的訂單，保留進行中其他寫入
      if (context && context.changes.size > 0) {
        queryClient.setQueryData<Order[]>(ORDERS_KEY, (current) =>
          current ? restoreOptimisticChanges(current, context.changes) : current,
        );
      }
      useAppStore.getState().bumpRollback();
      pushToast({
        tone: "error",
        title: messages.error,
        description:
          error instanceof Error ? `${error.message}（已回滾樂觀更新）` : "已回滾樂觀更新",
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<Order[]>(ORDERS_KEY, (old) =>
        old ? old.map((o) => (o.id === updated.id ? updated : o)) : old,
      );
      pushToast({ tone: "success", title: messages.success, description: `訂單 ${updated.code}` });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
    },
  });
}

export function useLockInventory() {
  return useOptimisticOrderMutation(
    (orderId, simulateFailure) => mockApi.lockInventory(orderId, { simulateFailure }),
    optimisticLockInventory,
    { success: "庫存已鎖定", error: "庫存鎖定失敗" },
  );
}

export function useShipOrder() {
  return useOptimisticOrderMutation(
    (orderId, simulateFailure) => mockApi.shipOrder(orderId, { simulateFailure }),
    optimisticShipOrder,
    { success: "訂單已出貨", error: "出貨失敗" },
  );
}

/* ------------------------------------------------------------------ */
/* 商品（server state 同樣走 React Query：列表 ['products']、詳情 ['products', id]） */
/* ------------------------------------------------------------------ */

export const PRODUCTS_KEY = ["products"] as const;
export const productKey = (id: string) => ["products", id] as const;

export function useProducts() {
  return useQuery({
    queryKey: PRODUCTS_KEY,
    queryFn: () => mockApi.listProducts(),
    staleTime: 30_000,
  });
}

export function useProduct(id: string | null) {
  return useQuery({
    queryKey: productKey(id ?? ""),
    queryFn: () => mockApi.getProduct(id!),
    enabled: Boolean(id),
    staleTime: 30_000,
  });
}

/**
 * 儲存商品：成功後 invalidate 列表與詳情，列表即反映最新名稱/價格區間/庫存。
 * toast 與導航由表單元件處理（儲存失敗要留在表單、不遺失輸入）。
 */
export function useSaveProduct() {
  const queryClient = useQueryClient();
  const simulateFailure = useAppStore((s) => s.simulateFailure);
  return useMutation({
    mutationFn: (product: Product) => mockApi.saveProduct(product, { simulateFailure }),
    onSuccess: (saved) => {
      queryClient.setQueryData(productKey(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: PRODUCTS_KEY });
    },
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
