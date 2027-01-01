import { type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  applyOrderEvent,
  generateOrders,
  mockApi,
  type Order,
} from "@commerceops/api-client";
import { ORDERS_KEY, useLockInventory, useShipOrder } from "@/lib/queries";
import { useAppStore } from "@/store/useAppStore";

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe("useOptimisticOrderMutation 真回滾與校正行為", () => {
  const initialAppState = useAppStore.getState();

  beforeEach(() => {
    vi.useFakeTimers();
    useAppStore.setState({
      ...initialAppState,
      toasts: [],
      simulateFailure: false,
      unreadCount: 0,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllTimers();
    vi.useRealTimers();
    useAppStore.setState({
      ...initialAppState,
      toasts: [],
      simulateFailure: false,
      unreadCount: 0,
    });
  });

  it("useLockInventory：進行中為樂觀值，失敗後回滾至 snapshot 並推出錯誤 toast", async () => {
    const queryClient = createTestQueryClient();
    const orders = generateOrders(50, 42);
    const target = orders.find((o) => !o.inventoryLocked)!;
    const stockBefore = target.items[0]!.stock;
    queryClient.setQueryData<Order[]>(ORDERS_KEY, orders);

    const deferred = createDeferred<Order>();
    const spy = vi.spyOn(mockApi, "lockInventory").mockReturnValue(deferred.promise);

    const { result } = renderHook(() => useLockInventory(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate(target.id);
    });

    expect(spy).toHaveBeenCalledWith(target.id, { simulateFailure: false });

    // 進行中：快取已反映樂觀鎖定與庫存扣減
    const inFlight = queryClient.getQueryData<Order[]>(ORDERS_KEY)!;
    const inFlightTarget = inFlight.find((o) => o.id === target.id)!;
    expect(inFlightTarget.inventoryLocked).toBe(true);
    expect(inFlightTarget.items[0]!.stock).toBe(Math.max(0, stockBefore - target.items[0]!.qty));

    // API 失敗 → 回滾到 snapshot 並推出錯誤 toast
    await act(async () => {
      deferred.reject(
        new ApiError("INVENTORY_LOCK_FAILED", "庫存鎖定失敗：倉庫系統暫時無回應（模擬）", 503),
      );
    });

    const rolledBack = queryClient.getQueryData<Order[]>(ORDERS_KEY)!;
    const rolledBackTarget = rolledBack.find((o) => o.id === target.id)!;
    expect(rolledBackTarget.inventoryLocked).toBe(false);
    expect(rolledBackTarget.items[0]!.stock).toBe(stockBefore);

    const toasts = useAppStore.getState().toasts;
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({
      tone: "error",
      title: "庫存鎖定失敗",
    });
    expect(toasts[0]!.description).toContain("已回滾樂觀更新");

    // 4500ms 後 toast 自動移除
    act(() => {
      vi.advanceTimersByTime(4500);
    });
    expect(useAppStore.getState().toasts).toHaveLength(0);
  });

  it("useLockInventory：成功後以 server 回傳值校正快取並推出成功 toast", async () => {
    const queryClient = createTestQueryClient();
    const orders = generateOrders(50, 42);
    const target = orders.find((o) => !o.inventoryLocked)!;
    queryClient.setQueryData<Order[]>(ORDERS_KEY, orders);

    const deferred = createDeferred<Order>();
    vi.spyOn(mockApi, "lockInventory").mockReturnValue(deferred.promise);

    const { result } = renderHook(() => useLockInventory(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate(target.id);
    });

    // 進行中為樂觀值
    const inFlightTarget = queryClient
      .getQueryData<Order[]>(ORDERS_KEY)!
      .find((o) => o.id === target.id)!;
    expect(inFlightTarget.inventoryLocked).toBe(true);

    // Server 回傳校正後的庫存（與樂觀扣減值不同，用來驗證 onSuccess 的校正）
    const serverReturned: Order = {
      ...target,
      inventoryLocked: true,
      warehouse: "高雄倉",
      items: target.items.map((it, idx) => (idx === 0 ? { ...it, stock: 777 } : it)),
    };

    await act(async () => {
      deferred.resolve(serverReturned);
    });

    const syncedTarget = queryClient
      .getQueryData<Order[]>(ORDERS_KEY)!
      .find((o) => o.id === target.id)!;
    expect(syncedTarget.inventoryLocked).toBe(true);
    expect(syncedTarget.warehouse).toBe("高雄倉");
    expect(syncedTarget.items[0]!.stock).toBe(777);

    const toasts = useAppStore.getState().toasts;
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({
      tone: "success",
      title: "庫存已鎖定",
      description: `訂單 ${target.code}`,
    });
  });

  it("useShipOrder：進行中流轉為已出貨，失敗後回滾回原狀態並推出錯誤 toast", async () => {
    const queryClient = createTestQueryClient();
    const orders = generateOrders(50, 42);
    const target = orders.find((o) => o.status === "paid" && o.inventoryLocked)!;
    queryClient.setQueryData<Order[]>(ORDERS_KEY, orders);

    const deferred = createDeferred<Order>();
    vi.spyOn(mockApi, "shipOrder").mockReturnValue(deferred.promise);

    const { result } = renderHook(() => useShipOrder(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate(target.id);
    });

    expect(
      queryClient.getQueryData<Order[]>(ORDERS_KEY)!.find((o) => o.id === target.id)!.status,
    ).toBe("shipped");

    await act(async () => {
      deferred.reject(new ApiError("SHIP_FAILED", "出貨失敗：物流系統暫時無回應（模擬）", 503));
    });

    expect(
      queryClient.getQueryData<Order[]>(ORDERS_KEY)!.find((o) => o.id === target.id)!.status,
    ).toBe(target.status);

    expect(useAppStore.getState().toasts[0]).toMatchObject({
      tone: "error",
      title: "出貨失敗",
    });
  });

  it("mutation 進行中寫入的其他訂單，失敗回滾時保留", async () => {
    const queryClient = createTestQueryClient();
    const orders = generateOrders(50, 42);
    const target = orders.find((o) => !o.inventoryLocked)!;
    queryClient.setQueryData<Order[]>(ORDERS_KEY, orders);

    const deferred = createDeferred<Order>();
    vi.spyOn(mockApi, "lockInventory").mockReturnValue(deferred.promise);

    const { result } = renderHook(() => useLockInventory(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate(target.id);
    });

    // 進行中：模擬即時事件插入一筆新訂單到 ['orders'] 快取
    const liveOrder: Order = {
      ...orders[0]!,
      id: "ord-live-during-mutation",
      code: "CO888888",
    };
    queryClient.setQueryData<Order[]>(ORDERS_KEY, (old) =>
      old
        ? applyOrderEvent(old, {
            eventId: "evt-live-1",
            seq: 1,
            type: "order.created",
            order: liveOrder,
            at: new Date().toISOString(),
          })
        : old,
    );

    expect(queryClient.getQueryData<Order[]>(ORDERS_KEY)).toHaveLength(orders.length + 1);
    expect(queryClient.getQueryData<Order[]>(ORDERS_KEY)!.some((o) => o.id === liveOrder.id)).toBe(
      true,
    );

    // 失敗後 onError 僅局部還原這次 mutation 改動的訂單，進行中寫入的其他訂單應保留
    await act(async () => {
      deferred.reject(
        new ApiError("INVENTORY_LOCK_FAILED", "庫存鎖定失敗：倉庫系統暫時無回應（模擬）", 503),
      );
    });

    const afterRollback = queryClient.getQueryData<Order[]>(ORDERS_KEY)!;
    expect(afterRollback.find((o) => o.id === target.id)!.inventoryLocked).toBe(false);
    expect(afterRollback).toHaveLength(orders.length + 1);
    expect(afterRollback.some((o) => o.id === liveOrder.id)).toBe(true);
  });

  it("mutation 進行中同一筆目標訂單被換成新物件，失敗回滾時保留新值", async () => {
    const queryClient = createTestQueryClient();
    const orders = generateOrders(50, 42);
    const target = orders.find((o) => !o.inventoryLocked)!;
    queryClient.setQueryData<Order[]>(ORDERS_KEY, orders);

    const deferred = createDeferred<Order>();
    vi.spyOn(mockApi, "lockInventory").mockReturnValue(deferred.promise);

    const { result } = renderHook(() => useLockInventory(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate(target.id);
    });

    // 進行中：模擬 refetch 回傳的伺服器最新值覆寫同一筆目標訂單
    const fresherServerOrder: Order = {
      ...target,
      inventoryLocked: true,
      warehouse: "高雄倉",
      items: target.items.map((it, idx) => (idx === 0 ? { ...it, stock: 555 } : it)),
    };
    queryClient.setQueryData<Order[]>(ORDERS_KEY, (old) =>
      old ? old.map((o) => (o.id === target.id ? fresherServerOrder : o)) : old,
    );

    await act(async () => {
      deferred.reject(
        new ApiError("INVENTORY_LOCK_FAILED", "庫存鎖定失敗：倉庫系統暫時無回應（模擬）", 503),
      );
    });

    const afterRollback = queryClient.getQueryData<Order[]>(ORDERS_KEY)!;
    const currentTarget = afterRollback.find((o) => o.id === target.id)!;
    expect(currentTarget).toEqual(fresherServerOrder);
    expect(currentTarget.warehouse).toBe("高雄倉");
    expect(currentTarget.items[0]!.stock).toBe(555);
  });
});
