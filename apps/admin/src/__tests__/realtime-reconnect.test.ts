import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  createMockRealtimeStack,
  generateOrders,
  nextReconnectDelay,
  type CommerceApi,
  type Order,
  type OrderCreatedEvent,
  type RealtimeClient,
  type RealtimeConnectionState,
} from "@commerceops/api-client";
import { ORDERS_KEY } from "@/lib/queries";
import { startRealtimeSync } from "@/lib/realtime-sync";

afterEach(() => {
  vi.useRealTimers();
});

describe("nextReconnectDelay 指數退避與 Full Jitter", () => {
  it("依 1s、2s、4s、8s、16s 遞增並在 30s 達上限", () => {
    const seq = [0, 1, 2, 3, 4, 5, 6].map((attempt) => nextReconnectDelay(attempt, () => 1));
    expect(seq).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000]);
  });

  it("random 邊界：0 回傳 0，接近 1 不超過當次上限", () => {
    expect(nextReconnectDelay(0, () => 0)).toBe(0);
    expect(nextReconnectDelay(4, () => 0)).toBe(0);

    const nearOne = nextReconnectDelay(2, () => 0.999999);
    expect(nearOne).toBeGreaterThan(3999);
    expect(nearOne).toBeLessThan(4000);
  });

  it("attempt 極大時不溢位，不產生 Infinity 或 NaN", () => {
    for (const huge of [1024, 10_000, Number.MAX_SAFE_INTEGER]) {
      const delay = nextReconnectDelay(huge, () => 0.5);
      expect(Number.isFinite(delay)).toBe(true);
      expect(Number.isNaN(delay)).toBe(false);
      expect(delay).toBe(15_000);
    }
  });
});

describe("RealtimeSimulator 自動重連、斷線模擬與計時器清理", () => {
  it("simulateDisconnect 自動進入 reconnecting，重連成功後 attempt 歸零", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T00:00:00.000Z"));

    const { realtime } = createMockRealtimeStack({
      realtime: { intervalMs: 60_000, random: () => 0.5 },
    });
    const states: RealtimeConnectionState[] = [];
    realtime.onStatus((s) => states.push(s));

    realtime.connect();
    expect(states.at(-1)).toEqual({ status: "connected", attempt: 0, nextRetryAt: null });

    const disconnectAt = Date.now();
    realtime.simulateDisconnect();
    // attempt=0, random=0.5 → delay=500ms
    expect(states.at(-1)).toEqual({
      status: "reconnecting",
      attempt: 1,
      nextRetryAt: disconnectAt + 500,
    });

    vi.advanceTimersByTime(500);
    expect(states.at(-1)).toEqual({ status: "connected", attempt: 0, nextRetryAt: null });

    realtime.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reconnect() 清除排程計時器並立即重試連線", () => {
    vi.useFakeTimers();
    const { realtime } = createMockRealtimeStack({
      realtime: { intervalMs: 60_000, random: () => 1 },
    });
    const states: RealtimeConnectionState[] = [];
    realtime.onStatus((s) => states.push(s));

    realtime.connect();
    realtime.simulateDisconnect();
    expect(states.at(-1)?.status).toBe("reconnecting");

    realtime.reconnect();
    expect(states.at(-1)).toEqual({ status: "connected", attempt: 0, nextRetryAt: null });

    realtime.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("simulateOutage 期間重試失敗並累進 attempt、server 仍產生事件且不推播，結束後重連成功並歸零", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T00:00:00.000Z"));

    // random=1 → 退避序列為 1s, 2s, 4s, 8s (總計 1+2+4+8 = 15s > 10s outage)
    const { api, realtime } = createMockRealtimeStack({
      apiDelayMs: 0,
      realtime: { intervalMs: 60_000, outageOrderIntervalMs: 3_000, random: () => 1 },
    });
    const states: RealtimeConnectionState[] = [];
    const liveEvents: OrderCreatedEvent[] = [];
    realtime.onStatus((s) => states.push(s));
    realtime.subscribe((e) => liveEvents.push(e));

    realtime.connect();
    realtime.simulateOutage(10_000);
    expect(states.at(-1)?.status).toBe("reconnecting");
    expect(states.at(-1)?.attempt).toBe(1);

    // 推進 9.5 秒：仍處於 outage，已累進至第 4 次重試，且不應收到任何即時推播
    vi.advanceTimersByTime(9_500);
    expect(states.at(-1)?.status).toBe("reconnecting");
    expect(states.at(-1)?.attempt).toBe(4);
    expect(liveEvents).toHaveLength(0);

    // 推進至第 15 秒：outage 結束後的重試成功，attempt 歸零
    vi.advanceTimersByTime(5_500);
    expect(states.at(-1)).toEqual({ status: "connected", attempt: 0, nextRetryAt: null });

    // outage 期間（3s, 6s, 9s）server 共產生 3 筆事件可供補送
    const page = await api.fetchOrderEventsSince(0);
    expect(page.truncated).toBe(false);
    expect(page.events).toHaveLength(3);
    expect(page.events.map((e) => e.seq)).toEqual([1, 2, 3]);
    expect(page.cursor).toBe(3);

    realtime.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("dispose() 在斷線模擬進行中會清掉所有計時器，無殘留計時器", () => {
    vi.useFakeTimers();
    const { realtime } = createMockRealtimeStack({
      realtime: { intervalMs: 15_000, outageOrderIntervalMs: 3_000, random: () => 0.5 },
    });

    realtime.connect();
    realtime.simulateOutage(10_000);
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    realtime.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("fetchOrderEventsSince 事件紀錄上限與 truncated 行為", () => {
  it("超出 maxEventLogSize 上限時，過舊 cursor 回傳 truncated: true，邊界 cursor 則正常補送", async () => {
    const { api, realtime } = createMockRealtimeStack({
      maxEventLogSize: 3,
      apiDelayMs: 0,
      realtime: { intervalMs: 60_000 },
    });

    realtime.connect();
    for (let i = 0; i < 5; i++) {
      realtime.pushNow();
    }
    // 僅保留 seq 3, 4, 5
    const truncatedRes = await api.fetchOrderEventsSince(1);
    expect(truncatedRes).toEqual({ events: [], cursor: 5, truncated: true });

    const boundaryRes = await api.fetchOrderEventsSince(2);
    expect(boundaryRes.truncated).toBe(false);
    expect(boundaryRes.cursor).toBe(5);
    expect(boundaryRes.events.map((e) => e.seq)).toEqual([3, 4, 5]);

    realtime.dispose();
  });
});

describe("startRealtimeSync：cursor 追蹤、去重、先補送後推播、truncated 整包 refetch 與 unmount 清理", () => {
  it("同一事件從即時推播與補送兩路到達，只會插入快取一次", async () => {
    const baseOrders = generateOrders(5, 7);
    const duplicateOrder: Order = { ...baseOrders[0]!, id: "ord-dup-1", code: "CO888001" };
    const duplicateEvent: OrderCreatedEvent = {
      eventId: "evt-ord-dup-1",
      seq: 1,
      type: "order.created",
      order: duplicateOrder,
      at: new Date().toISOString(),
    };

    let statusHandler: ((s: RealtimeConnectionState) => void) | null = null;
    let eventHandler: ((e: OrderCreatedEvent) => void) | null = null;

    const fakeRealtime: RealtimeClient = {
      connect: () => statusHandler?.({ status: "connected", attempt: 0, nextRetryAt: null }),
      disconnect: () => statusHandler?.({ status: "disconnected", attempt: 0, nextRetryAt: null }),
      dispose: () => {},
      subscribe: (h) => {
        eventHandler = h;
        return () => {
          eventHandler = null;
        };
      },
      onStatus: (h) => {
        statusHandler = h;
        return () => {
          statusHandler = null;
        };
      },
      pushNow: () => {},
      simulateDisconnect: () =>
        statusHandler?.({ status: "reconnecting", attempt: 1, nextRetryAt: Date.now() + 1000 }),
      reconnect: () => statusHandler?.({ status: "connected", attempt: 0, nextRetryAt: null }),
      simulateOutage: () => {},
    };

    const fakeApi: Pick<CommerceApi, "fetchOrderEventsSince"> = {
      fetchOrderEventsSince: async () => ({
        events: [duplicateEvent],
        cursor: 1,
        truncated: false,
      }),
    };

    const queryClient = new QueryClient();
    queryClient.setQueryData<Order[]>(ORDERS_KEY, baseOrders);

    const onBackfillComplete = vi.fn();
    const onLiveOrder = vi.fn();
    const handle = startRealtimeSync({
      queryClient,
      realtime: fakeRealtime,
      api: fakeApi,
      onStateChange: () => {},
      onLiveOrder,
      onBackfillComplete,
    });

    // 即時推播先到達
    eventHandler!(duplicateEvent);
    expect(onLiveOrder).toHaveBeenCalledTimes(1);
    expect(handle.getLastSeenSeq()).toBe(1);

    // 斷線重連後，補送又回傳同一事件
    fakeRealtime.simulateDisconnect();
    fakeRealtime.reconnect();
    await Promise.resolve();
    await Promise.resolve();

    const cached = queryClient.getQueryData<Order[]>(ORDERS_KEY)!;
    expect(cached.filter((o) => o.id === "ord-dup-1")).toHaveLength(1);
    expect(cached).toHaveLength(baseOrders.length + 1);
    // 實際新插入 0 筆，不應跳「補送 0 筆」通知
    expect(onBackfillComplete).not.toHaveBeenCalled();

    handle.stop();
  });

  it("重連後先完成補送再套用期間暫存的即時推播，且 cursor 跨兩路單調更新", async () => {
    const baseOrders = generateOrders(3, 11);
    const backfillEvent: OrderCreatedEvent = {
      eventId: "evt-bf-1",
      seq: 2,
      type: "order.created",
      order: { ...baseOrders[0]!, id: "ord-bf-1", code: "CO888002" },
      at: new Date().toISOString(),
    };
    const liveEventDuringBackfill: OrderCreatedEvent = {
      eventId: "evt-live-2",
      seq: 3,
      type: "order.created",
      order: { ...baseOrders[0]!, id: "ord-live-2", code: "CO888003" },
      at: new Date().toISOString(),
    };

    let statusHandler: ((s: RealtimeConnectionState) => void) | null = null;
    let eventHandler: ((e: OrderCreatedEvent) => void) | null = null;
    let resolveBackfill!: (v: {
      events: OrderCreatedEvent[];
      cursor: number;
      truncated: boolean;
    }) => void;

    const fakeRealtime: RealtimeClient = {
      connect: () => statusHandler?.({ status: "connected", attempt: 0, nextRetryAt: null }),
      disconnect: () => statusHandler?.({ status: "disconnected", attempt: 0, nextRetryAt: null }),
      dispose: () => {},
      subscribe: (h) => {
        eventHandler = h;
        return () => {
          eventHandler = null;
        };
      },
      onStatus: (h) => {
        statusHandler = h;
        return () => {
          statusHandler = null;
        };
      },
      pushNow: () => {},
      simulateDisconnect: () =>
        statusHandler?.({ status: "reconnecting", attempt: 1, nextRetryAt: Date.now() + 1000 }),
      reconnect: () => statusHandler?.({ status: "connected", attempt: 0, nextRetryAt: null }),
      simulateOutage: () => {},
    };

    const fakeApi: Pick<CommerceApi, "fetchOrderEventsSince"> = {
      fetchOrderEventsSince: () =>
        new Promise((resolve) => {
          resolveBackfill = resolve;
        }),
    };

    const queryClient = new QueryClient();
    queryClient.setQueryData<Order[]>(ORDERS_KEY, baseOrders);

    const callOrder: string[] = [];
    const handle = startRealtimeSync({
      queryClient,
      realtime: fakeRealtime,
      api: fakeApi,
      onStateChange: () => {},
      onLiveOrder: (e) => callOrder.push(`live:${e.order.id}`),
      onBackfillComplete: (n) => callOrder.push(`backfill:${n}`),
    });

    fakeRealtime.simulateDisconnect();
    fakeRealtime.reconnect();

    // 補送尚未回來前就收到即時推播：應先暫存，不得搶先套用
    eventHandler!(liveEventDuringBackfill);
    expect(callOrder).toEqual([]);

    // 補送回來後：先套用補送，再沖刷暫存的即時推播
    resolveBackfill({ events: [backfillEvent], cursor: 2, truncated: false });
    await Promise.resolve();
    await Promise.resolve();

    expect(callOrder).toEqual(["backfill:1", "live:ord-live-2"]);
    expect(handle.getLastSeenSeq()).toBe(3);

    handle.stop();
  });

  it("補送回傳 truncated: true 時改為整包 invalidate/refetch 並推進 cursor", async () => {
    vi.useFakeTimers();
    const { api, realtime } = createMockRealtimeStack({
      maxEventLogSize: 2,
      apiDelayMs: 0,
      realtime: { intervalMs: 60_000, outageOrderIntervalMs: 1_000, random: () => 0.5 },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    queryClient.setQueryData<Order[]>(ORDERS_KEY, generateOrders(3, 5));

    const onBackfillComplete = vi.fn();
    const handle = startRealtimeSync({
      queryClient,
      realtime,
      api,
      onStateChange: () => {},
      onLiveOrder: () => {},
      onBackfillComplete,
    });

    // 斷線 5 秒且每秒產生 1 筆（共 5 筆 > maxEventLogSize 2）→ 觸發 truncated: true
    realtime.simulateOutage(5_000);
    await vi.advanceTimersByTimeAsync(15_000);

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ORDERS_KEY });
    expect(onBackfillComplete).not.toHaveBeenCalled();
    expect(handle.getLastSeenSeq()).toBeGreaterThanOrEqual(4);

    handle.stop();
    queryClient.clear();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("補送失敗（fetchOrderEventsSince reject）時回退整包 invalidate，不推進失敗 cursor 並沖刷暫存即時事件", async () => {
    const baseOrders = generateOrders(3, 17);
    const liveBeforeDisconnect: OrderCreatedEvent = {
      eventId: "evt-live-before-fail",
      seq: 2,
      type: "order.created",
      order: { ...baseOrders[0]!, id: "ord-live-before-fail", code: "CO888004" },
      at: new Date().toISOString(),
    };
    const liveDuringBackfill: OrderCreatedEvent = {
      eventId: "evt-live-during-fail",
      seq: 5,
      type: "order.created",
      order: { ...baseOrders[0]!, id: "ord-live-during-fail", code: "CO888005" },
      at: new Date().toISOString(),
    };

    let statusHandler: ((s: RealtimeConnectionState) => void) | null = null;
    let eventHandler: ((e: OrderCreatedEvent) => void) | null = null;
    let rejectBackfill!: (reason?: unknown) => void;

    const fakeRealtime: RealtimeClient = {
      connect: () => statusHandler?.({ status: "connected", attempt: 0, nextRetryAt: null }),
      disconnect: () => statusHandler?.({ status: "disconnected", attempt: 0, nextRetryAt: null }),
      dispose: () => {},
      subscribe: (h) => {
        eventHandler = h;
        return () => {
          eventHandler = null;
        };
      },
      onStatus: (h) => {
        statusHandler = h;
        return () => {
          statusHandler = null;
        };
      },
      pushNow: () => {},
      simulateDisconnect: () =>
        statusHandler?.({ status: "reconnecting", attempt: 1, nextRetryAt: Date.now() + 1000 }),
      reconnect: () => statusHandler?.({ status: "connected", attempt: 0, nextRetryAt: null }),
      simulateOutage: () => {},
    };

    const fakeApi: Pick<CommerceApi, "fetchOrderEventsSince"> = {
      fetchOrderEventsSince: () =>
        new Promise((_, reject) => {
          rejectBackfill = reject;
        }),
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    queryClient.setQueryData<Order[]>(ORDERS_KEY, baseOrders);

    const onLiveOrder = vi.fn();
    const onBackfillComplete = vi.fn();
    const handle = startRealtimeSync({
      queryClient,
      realtime: fakeRealtime,
      api: fakeApi,
      onStateChange: () => {},
      onLiveOrder,
      onBackfillComplete,
    });

    eventHandler!(liveBeforeDisconnect);
    expect(handle.getLastSeenSeq()).toBe(2);

    fakeRealtime.simulateDisconnect();
    fakeRealtime.reconnect();

    // 補送進行中收到即時事件：先暫存，不得搶先套用
    eventHandler!(liveDuringBackfill);
    expect(onLiveOrder).toHaveBeenCalledTimes(1);
    expect(handle.getLastSeenSeq()).toBe(2);

    // 補送在 runBackfill 內 reject（不在測試端 catch）
    rejectBackfill(new Error("backfill failed"));
    await vi.waitFor(() => {
      expect(onLiveOrder).toHaveBeenCalledTimes(2);
    });

    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ORDERS_KEY });
    expect(onBackfillComplete).not.toHaveBeenCalled();

    const cached = queryClient.getQueryData<Order[]>(ORDERS_KEY)!;
    expect(cached.some((o) => o.id === "ord-live-during-fail")).toBe(true);
    expect(handle.getLastSeenSeq()).toBe(5);

    handle.stop();
    queryClient.clear();
  });

  it("補送進行中呼叫 stop() 後才 reject，不呼叫 invalidate 且不套用暫存事件", async () => {
    const baseOrders = generateOrders(3, 23);
    const liveDuringBackfill: OrderCreatedEvent = {
      eventId: "evt-live-stopped",
      seq: 4,
      type: "order.created",
      order: { ...baseOrders[0]!, id: "ord-live-stopped", code: "CO888006" },
      at: new Date().toISOString(),
    };

    let statusHandler: ((s: RealtimeConnectionState) => void) | null = null;
    let eventHandler: ((e: OrderCreatedEvent) => void) | null = null;
    let rejectBackfill!: (reason?: unknown) => void;

    const fakeRealtime: RealtimeClient = {
      connect: () => statusHandler?.({ status: "connected", attempt: 0, nextRetryAt: null }),
      disconnect: () => statusHandler?.({ status: "disconnected", attempt: 0, nextRetryAt: null }),
      dispose: () => {},
      subscribe: (h) => {
        eventHandler = h;
        return () => {
          eventHandler = null;
        };
      },
      onStatus: (h) => {
        statusHandler = h;
        return () => {
          statusHandler = null;
        };
      },
      pushNow: () => {},
      simulateDisconnect: () =>
        statusHandler?.({ status: "reconnecting", attempt: 1, nextRetryAt: Date.now() + 1000 }),
      reconnect: () => statusHandler?.({ status: "connected", attempt: 0, nextRetryAt: null }),
      simulateOutage: () => {},
    };

    const fakeApi: Pick<CommerceApi, "fetchOrderEventsSince"> = {
      fetchOrderEventsSince: () =>
        new Promise((_, reject) => {
          rejectBackfill = reject;
        }),
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    queryClient.setQueryData<Order[]>(ORDERS_KEY, baseOrders);

    const onLiveOrder = vi.fn();
    const onBackfillComplete = vi.fn();
    const handle = startRealtimeSync({
      queryClient,
      realtime: fakeRealtime,
      api: fakeApi,
      onStateChange: () => {},
      onLiveOrder,
      onBackfillComplete,
    });

    fakeRealtime.simulateDisconnect();
    fakeRealtime.reconnect();

    eventHandler!(liveDuringBackfill);
    handle.stop();

    rejectBackfill(new Error("backfill rejected after stop"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(onLiveOrder).not.toHaveBeenCalled();
    expect(onBackfillComplete).not.toHaveBeenCalled();
    expect(handle.getLastSeenSeq()).toBe(0);

    const cached = queryClient.getQueryData<Order[]>(ORDERS_KEY)!;
    expect(cached.some((o) => o.id === "ord-live-stopped")).toBe(false);

    queryClient.clear();
  });
});
