# AGENTS.md — AI 輔助開發規範

本專案使用 AI 編程工具（Claude Code / GitHub Copilot / Codex 等）輔助開發。這份文件是給 AI 與人類開發者共同遵守的專案規範，讓 AI 產出的程式碼符合團隊標準，而不是每次重新猜。

## 專案邊界（不可違反）

- 所有資料皆為合成 mock。**不得**把 mock 數字、指標寫成真實營運成果；未實測的效能數字不得宣稱達成，目標值與實測值分開標。
- 後端只存在於 `packages/api-client` 的 mock 實作。新增功能先定義 `CommerceApi` / `RealtimeClient` 介面，再寫 mock 實作，最後接 UI。
- 不新增真實金流、物流、第三方追蹤或任何會把資料送出本機的整合，除非任務明確要求。

## 狀態管理規則

- Server state 一律 React Query；KPI、佇列等衍生資料用 `useMemo`/select 從 `['orders']` 快取衍生，**不要**複製一份到 Zustand。
- Zustand 只放 client state（角色、UI 開關、toast、模擬開關）。
- 篩選/排序/分頁放 URL search params。
- 即時事件寫入 React Query 快取並去重，不另開事件狀態。
- Mutation 預設樂觀更新 + 局部還原：只還原這次 mutation 改到的訂單，進行中其他寫入保留（參考 `src/lib/queries.ts` 的 `useOptimisticOrderMutation` 與 `src/lib/optimistic-rollback.ts`）。

## 元件與樣式規則

- 共用元件放 `packages/ui`，頁面專屬元件放 `apps/admin/src/components`。
- 顏色/間距用既有 token 與 Tailwind class；訂單狀態色票全站一致（待付款=amber、已付款=blue、揀貨中=violet、已出貨=emerald、已取消=slate），不要在頁面自創顏色。
- 權限呈現用 `<Can permission="...">` 或 `can(role, ...)`，不要在頁面寫 `role === "ops"` 之類的硬編碼判斷。
- 互動元素需可鍵盤操作（focus 樣式、aria-label、role），揀貨台是鍵盤操作示範，改它時不可退化。

## AI 協作分工

適合交給 AI：樣板程式碼、測試案例草稿、重構（改名/抽函式）、文件初稿、型別補齊。
不交給 AI 自行決定：架構切分、權限模型、狀態邊界、效能預算、對外宣稱的數字。這些由人決定，AI 執行並在 PR 說明理由。

## Review Checklist（人類審 AI 產碼時逐項看）

- [ ] 有沒有把 server state 複製進 Zustand 或 component state？
- [ ] 權限是否走 `can()` / `<Can>`，唯讀與倉管角色是否仍被正確擋下？
- [ ] 樂觀更新失敗是否回滾？錯誤訊息是否給使用者看得懂的說明？
- [ ] 新元件是否用了 Design System token，而非自創色票？
- [ ] 是否新增了不必要的依賴？bundle 影響多大（見 docs/performance-budget.md）？
- [ ] 測試是否涵蓋新邏輯（純函式優先抽到 api-client 或 lib 再測）？
- [ ] 文件（README/ADR）是否同步更新？mock 邊界是否仍誠實標示？

## 驗證指令（交付前必跑）

```bash
pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build
```
