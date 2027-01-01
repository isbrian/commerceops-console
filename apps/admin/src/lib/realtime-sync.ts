import type { QueryClient } from "@tanstack/react-query";
import {
  applyOrderEvent,
  type CommerceApi,
  type Order,
  type OrderCreatedEvent,
  type RealtimeClient,
  type RealtimeConnectionState,
} from "@commerceops/api-client";
import { ORDERS_KEY } from "@/lib/queries";

export interface RealtimeSyncOptions {
  queryClient: QueryClient;
  realtime: RealtimeClient;
  api: Pick<CommerceApi, "fetchOrderEventsSince">;
  onStateChange: (state: RealtimeConnectionState) => void;
  onLiveOrder: (event: OrderCreatedEvent) => void;
  onBackfillComplete: (insertedCount: number) => void;
}

export interface RealtimeSyncHandle {
  getLastSeenSeq: () => number;
  stop: () => void;
}

/**
 * 橋接 RealtimeClient 與 React Query `['orders']` 快取：
 * - 即時與補送兩路皆更新單調遞增的 lastSeenSeq（cursor）。
 * - 斷線重連成功後，先暫存即時事件並呼叫 fetchOrderEventsSince(cursor) 補送，
 *   補送完成後再沖刷暫存的即時事件，確保「先補送、再恢復即時推播」。
 * - 若事件紀錄已被截斷（truncated: true）或補送失敗，改為整包 invalidate/refetch `['orders']`。
 * - 所有快取寫入一律經 `applyOrderEvent`（以 order.id 去重），不另開事件狀態。
 */
export function startRealtimeSync(opts: RealtimeSyncOptions): RealtimeSyncHandle {
  const { queryClient, realtime, api, onStateChange, onLiveOrder, onBackfillComplete } = opts;

  let lastSeenSeq = 0;
  let hasConnectedOnce = false;
  let wasInterrupted = false;
  let backfilling = false;
  let disposed = false;
  let backfillToken = 0;
  const bufferedLiveEvents: OrderCreatedEvent[] = [];

  const applyEventToCache = (event: OrderCreatedEvent): boolean => {
    lastSeenSeq = Math.max(lastSeenSeq, event.seq);
    let inserted = false;
    queryClient.setQueryData<Order[]>(ORDERS_KEY, (old) => {
      if (!old) return old;
      const next = applyOrderEvent(old, event);
      inserted = next !== old;
      return next;
    });
    return inserted;
  };

  const deliverLiveEvent = (event: OrderCreatedEvent) => {
    const inserted = applyEventToCache(event);
    if (inserted) {
      onLiveOrder(event);
    }
  };

  const flushBufferedLiveEvents = () => {
    while (bufferedLiveEvents.length > 0 && !disposed && !backfilling) {
      const nextEvent = bufferedLiveEvents.shift()!;
      deliverLiveEvent(nextEvent);
    }
  };

  const invalidateOrders = async () => {
    try {
      await queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
    } catch {
      // ponytail: minimum: React Query invalidate 預設不拋錯，此處兜底避免 unhandled rejection | upgrade if: 需區分重試策略或上報錯誤監控
    }
  };

  const runBackfill = async () => {
    const token = ++backfillToken;
    backfilling = true;
    try {
      const res = await api.fetchOrderEventsSince(lastSeenSeq);
      if (disposed || token !== backfillToken) return;

      if (res.truncated) {
        lastSeenSeq = Math.max(lastSeenSeq, res.cursor);
        await invalidateOrders();
        if (disposed || token !== backfillToken) return;
      } else {
        let insertedCount = 0;
        for (const event of res.events) {
          if (applyEventToCache(event)) {
            insertedCount++;
          }
        }
        lastSeenSeq = Math.max(lastSeenSeq, res.cursor);
        if (insertedCount > 0) {
          onBackfillComplete(insertedCount);
        }
      }
    } catch {
      // ponytail: minimum: 補送失敗不輸出例外細節至 console/UI，直接回退整包 refetch | upgrade if: 接入錯誤監控服務時於此上報
      if (!disposed && token === backfillToken) {
        await invalidateOrders();
      }
    } finally {
      if (!disposed && token === backfillToken) {
        backfilling = false;
        flushBufferedLiveEvents();
      }
    }
  };

  const offStatus = realtime.onStatus((state) => {
    if (disposed) return;
    onStateChange(state);

    if (state.status === "reconnecting" || state.status === "disconnected") {
      if (hasConnectedOnce) {
        wasInterrupted = true;
      }
      if (backfilling) {
        backfillToken++;
        backfilling = false;
        bufferedLiveEvents.length = 0;
      }
      return;
    }

    if (state.status === "connected") {
      if (hasConnectedOnce && wasInterrupted) {
        wasInterrupted = false;
        void runBackfill();
      }
      hasConnectedOnce = true;
    }
  });

  const offEvent = realtime.subscribe((event) => {
    if (disposed) return;
    if (backfilling) {
      bufferedLiveEvents.push(event);
      return;
    }
    deliverLiveEvent(event);
  });

  realtime.connect();

  return {
    getLastSeenSeq: () => lastSeenSeq,
    stop: () => {
      disposed = true;
      backfillToken++;
      backfilling = false;
      bufferedLiveEvents.length = 0;
      offStatus();
      offEvent();
      realtime.disconnect();
    },
  };
}
