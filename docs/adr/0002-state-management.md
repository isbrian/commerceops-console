# ADR-0002：狀態管理分工（React Query / Zustand / URL）

狀態：已採用（2026-12-29）

## 背景

後台同時有三種狀態：後端資料（訂單、庫存）、即時推播事件、UI 狀態（角色、側欄、toast）、篩選條件。混在一起是後台專案最常見的維護災難：同一份訂單在三個地方各存一份、即時事件更新了列表但 KPI 沒更新。

## 決策

| 狀態         | 工具              | 理由                                                                                        |
| ------------ | ----------------- | ------------------------------------------------------------------------------------------- |
| Server state | React Query       | 快取、失效、樂觀更新、回滾都有成熟模型；`['orders']` 單一快取，KPI/揀貨佇列衍生自同一份資料 |
| Client state | Zustand           | 輕量、無 provider 巢狀；只放角色/UI/模擬開關，不放後端資料                                  |
| 篩選狀態     | URL search params | 可分享連結、可回上一頁、重新整理不遺失                                                      |

即時事件處理：WebSocket 事件直接 `setQueryData` 寫入 React Query 快取，並以 `order.id` 去重（重連補送不重複）。不把事件存進 Zustand 再同步，那是第二份真相來源。

Mutation 模式：樂觀更新（onMutate 記錄改動的訂單原值與樂觀值、先改快取）→ 失敗逐筆局部還原（僅當快取中該筆與本次寫入的樂觀值一致時才還原，保留進行中其他寫入）+ toast → 成功以 server 回傳值校正 → onSettled invalidate。不用整份 snapshot 覆寫，是因為測試證實整份 snapshot 回滾會蓋掉 mutation 進行中由即時事件或補送寫入的訂單。封裝在 `useOptimisticOrderMutation`（搭配 `optimistic-rollback.ts`），新 mutation 直接套用。

## 代價與邊界

- mock 階段 `fetchOrders()` 一次回 10,000 筆；接真實後端後改 server-side 篩選+分頁，快取鍵需帶篩選參數（`['orders', filters]`），KPI 改由後端聚合 API 提供，屆時本 ADR 需修訂。
- 角色目前存 Zustand（demo 切換）；真實環境改由 auth session / token claims 決定，前端只做呈現層控管。
