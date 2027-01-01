# ADR-0005：WebSocket 自動重連退避與事件補送

狀態：已採用（2026-12-31）

## 背景

既有 `RealtimeSimulator` 僅提供手動重連（固定延遲 800ms），且斷線期間的訂單事件直接遺失。正式營運後台的即時連線必須同時解決兩個問題：

1. 斷線重連時不能以固定短間隔狂打伺服器，需具備上限與隨機抖動（jitter）以避免大量 client 同時重連造成驚群效應（thundering herd）。
2. 網路短暫中斷後，斷線期間於伺服器端產生的事件必須能依序號補回，且補送與即時推播交錯時不得在快取產生重複資料。

## 決策

### 1. 指數退避與 Full Jitter

退避延遲由純函式 `nextReconnectDelay(attempt, random, opts)` 計算（`attempt` 從 `0` 起算，預設 `baseMs = 1000`、`maxMs = 30000`）：

```text
delay = random() × min(maxMs, baseMs × 2^attempt)
```

- 選擇 **Full Jitter** 而非固定指數間隔，將重試流量均勻分散在 `[0, cap]` 區間內，降低大量 client 同時恢復時的尖峰負載。
- 上限釘死在 30 秒，並對極大 `attempt` 做有限數檢查，避免 `2^attempt` 溢位產生 `Infinity` 或 `NaN`。
- `RealtimeClient` 透過 `onStatus` 輸出 `{ status, attempt, nextRetryAt }`；UI 倒數直接由 `nextRetryAt - Date.now()` 推算，不自行累加秒數。
- 重連成功後 `attempt` 歸零、`nextRetryAt` 重設為 `null`；使用者點擊「立即重連」(`reconnect()`) 會先清除排程中的退避計時器再立即重試。

### 2. 事件序號（cursor）與補送順序

- `mockDb` 為每一筆新訂單事件配置單調遞增的 `seq`，並保留最近 500 筆事件紀錄（記憶體陣列）。
- `CommerceApi.fetchOrderEventsSince(cursor)` 回傳 `{ events, cursor, truncated }`，`events` 依 `seq` 遞增排序。
- Client 端橋接層（`startRealtimeSync`）維護 `lastSeenSeq`，**即時推播與補送兩路皆以 `Math.max` 單調更新**。
- 重連成功時採取「**先補送、再恢復即時推播**」：
  - 補送請求進行中若已有即時事件到達，先暫存於區域緩衝佇列；
  - 待 `fetchOrderEventsSince(lastSeenSeq)` 完成寫入快取（並於實際新增筆數 `N > 0` 時跳出「斷線期間補送 N 筆」toast）後，再依序沖刷緩衝佇列中的即時事件。

### 3. 去重與快取單一真相來源

- 延續 ADR-0002：無論即時推播或補送事件，一律透過 `queryClient.setQueryData(['orders'], ...)` 搭配 `applyOrderEvent`（以 `order.id` 去重）寫入 React Query 快取，不另開第二份事件狀態。
- 若同一事件同時從即時與補送兩路抵達，只會插入一次，且不會誤計入補送筆數或重複觸發通知。

### 4. 事件紀錄截斷（`truncated: true`）回退策略

- 若斷線時間過長導致伺服器已淘汰 client 所需的舊事件（`cursor < oldestKeptSeq - 1`），`fetchOrderEventsSince` 回傳 `{ events: [], cursor: latestSeq, truncated: true }`。
- Client 收到 `truncated: true` 後，不嘗試不完整補送，而是推進 `lastSeenSeq` 並呼叫 `queryClient.invalidateQueries({ queryKey: ['orders'] })` 執行整包 refetch，確保畫面與伺服器一致。

### 5. 計時器與生命週期清理

- `RealtimeClient` 新增 `dispose()`；`disconnect()` 與 `dispose()` 皆會清除所有內部計時器（即時輪詢、退避重試、斷線模擬產單與結束計時器）。
- UI 層倒數以 `useSyncExternalStore` 僅在 `status === "reconnecting"` 時建立 1 秒 interval，恢復連線或 unmount 時立即清除。
- 無障礙設計：狀態文字（已連線／重連中／已斷線）置於 `aria-live="polite"` 區內於狀態轉變時朗讀一次，倒數秒數放在 `aria-live` 之外，避免螢幕閱讀器每秒重複朗讀。

### 6. 補送失敗回退

- **回退行為**：若重連後的 `fetchOrderEventsSince(cursor)` reject，`startRealtimeSync` 在 `catch` 內先檢查 `!disposed && token === backfillToken`；若仍有效，呼叫 `queryClient.invalidateQueries({ queryKey: ['orders'] })` 執行整包 refetch（並吸收 `invalidateQueries` 自身可能的錯誤，避免產生 unhandled rejection，且不將例外細節輸出至 console 或 UI）。完成後仍由 `finally` 依既有條件（`!disposed && token === backfillToken`）結束 `backfilling` 並沖刷暫存的即時事件。若補送進行中已 `stop()` 或因再次斷線使 `backfillToken` 過期，則不呼叫 invalidate、也不沖刷暫存佇列。
- **為何不推進 cursor**：補送失敗代表未取得伺服器確認的最新事件序號，因此失敗路徑本身不推進 `lastSeenSeq`；斷線空窗內遺漏的訂單由整包 refetch 補回，`lastSeenSeq` 僅在後續沖刷暫存即時事件或新推播抵達時依實際套用的事件序號以 `Math.max` 單調更新。
- **與 `truncated: true` 回退的關係**：兩者皆以整包 `invalidateQueries({ queryKey: ['orders'] })` 作為最終一致性保底；差異在於 `truncated: true` 帶有伺服器回傳的最新 `cursor`，會先推進 `lastSeenSeq` 再 refetch，而補送失敗無有效伺服器回應，故不推進 `lastSeenSeq`。

## 已知限制與邊界

- **樂觀更新與補送競態（已解決）**：原實作中 `useOptimisticOrderMutation` 在 `onMutate` 備份整份 `['orders']` 快取作為 `snapshot`，若補送（或即時推播）恰好在樂觀更新進行中寫入新訂單，且該筆 mutation 隨後失敗回滾，整份 `snapshot` 覆蓋會暫時抹掉剛補送的訂單（直到 `onSettled` 觸發的 `invalidateQueries` refetch 補回）。現已改為局部還原（`optimistic-rollback.ts`）：`onMutate` 僅記錄受影響訂單的 `{ original, optimistic }`，`onError` 僅在快取中該筆與本次寫入的樂觀值一致時才還原為 `original`，保留進行中的補送、即時事件與其他寫入。
- **補送失敗回退邊界**：mock 的 `fetchOrderEventsSince` 不主動失敗，失敗回退路徑以單元測試的 `fakeApi` 驗證；實作層僅觸發整包 `invalidateQueries` 而不新增錯誤提示 UI 或外部日誌上報，未來接入真實後端與錯誤監控時可於 catch 處補上上報機制。
- **mock 邊界**：事件紀錄僅存於瀏覽器記憶體（上限 500 筆），重新整理頁面即重置；真實後端應改由持久化事件流（如 Redis Stream / Kafka / DB event log）搭配 server-side cursor 實作。
