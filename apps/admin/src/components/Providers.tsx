"use client";

import { useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { mockApi, realtime } from "@commerceops/api-client";
import { startRealtimeSync } from "@/lib/realtime-sync";
import { useAppStore } from "@/store/useAppStore";

/**
 * 即時事件橋接：WebSocket（模擬器）事件與重連補送皆直接寫入 React Query 快取，
 * 不另開一份 client state。去重在 applyOrderEvent 以 order.id 處理，
 * 重連補送同一事件不會重複插入。
 */
function RealtimeBridge() {
  const queryClient = useQueryClient();
  const pushToast = useAppStore((s) => s.pushToast);
  const setRealtimeState = useAppStore((s) => s.setRealtimeState);
  const bumpUnread = useAppStore((s) => s.bumpUnread);

  useEffect(() => {
    const handle = startRealtimeSync({
      queryClient,
      realtime,
      api: mockApi,
      onStateChange: setRealtimeState,
      onLiveOrder: (event) => {
        bumpUnread();
        pushToast({
          tone: "info",
          title: "新訂單進來了（即時推播・mock）",
          description: `${event.order.code}・${event.order.channel}・NT$ ${event.order.total.toLocaleString("zh-TW")}`,
        });
      },
      onBackfillComplete: (insertedCount) => {
        bumpUnread(insertedCount);
        pushToast({
          tone: "info",
          title: `斷線期間補送 ${insertedCount} 筆`,
          description: "已依事件序號補齊並去重寫入快取（mock）",
        });
      },
    });
    return () => {
      handle.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient]);

  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <RealtimeBridge />
      {children}
    </QueryClientProvider>
  );
}
