# AI 交接文件 — CommerceOps Console

> 用途：讓接手的 AI（或人類工程師）在不讀完整段對話的情況下，快速理解這個專案是什麼、做到哪、怎麼跑、哪些事不能做、下一步是什麼。
> 最後更新：2027-01-01。先讀本文件，再讀 [AGENTS.md](../AGENTS.md)（專案規範，具約束力）與 [README.md](../README.md)（架構與 demo 流程）。

---

## 1. 專案定位

- **是什麼**：電商營運中台的前端架構展示專案（portfolio），Monorepo 含 admin 後台、WMS 揀貨台、storefront 消費者前台。
- **為什麼做**：用一個完整的電商營運情境展示前端工程實踐，涵蓋 React／TypeScript／Next.js、Design System、React Query／Zustand、REST＋WebSocket、複雜表單、資料視覺化、權限控管、效能與 Core Web Vitals、Unit＋E2E 測試、AI 輔助開發工具導入、微前端／Monorepo 評估。
- **展示策略**：不做六個淺 CRUD，做一條深的垂直流程「即時接單 → 鎖庫存 → WMS 揀貨 → 出貨 → KPI 更新」，外加 SKU 規格矩陣複雜表單、Design System 展示頁與 SSG 商品頁。每個技術點都要能回答「為什麼這樣選、代價是什麼、怎麼量測」。
- **誠實邊界（不可違反）**：所有資料皆合成 mock，後端只存在於 `packages/api-client` 的 mock 實作。不連真實後端、金流、物流。不得把 mock 數字寫成真實營運成果；未實測指標不得宣稱達成；Lighthouse（不論 localhost 或 Vercel CDN）都是 lab data，不是真實使用者 field CWV；站內 Web Vitals 面板僅在瀏覽器內呈現、不回傳外部。正式 demo 部署於 Vercel（admin `https://commerceops-console.vercel.app`、storefront `https://commerceops-storefront.vercel.app`），兩站皆為 `noindex`。UI 與文件內皆有標示，改版時不可拿掉。

## 2. 目前狀態（2027-01-01，已驗證）

已完成並於本機與 CI 實跑驗證，並部署至 Vercel production（`main` 分支）：

- **Monorepo**：Turborepo 2.11 + pnpm 10.15 workspace，`apps/admin`（Next.js 16.5.3、React 19.3.1，App Router，port 3000）、`apps/storefront`（Next.js 16.5.3、React 19.3.1，SSG+ISR，port 3001）、`packages/ui`（Design System + 共用 tokens + Web Vitals 面板）、`packages/api-client`（型別化 mock API + WebSocket 重連模擬）、`packages/config`（共用 TS 設定）。
- **Admin**：儀表板 KPI、銷售趨勢圖、通路別營收／訂單數長條圖；10,000 筆訂單虛擬捲動與 URL 篩選；mock WebSocket 即時接單（toast、未讀、指數退避自動重連與事件補送、事件去重，見 ADR-0005）；庫存鎖定與出貨樂觀更新＋局部還原（僅還原仍等於樂觀值的訂單，保留進行中其他寫入）；WMS 揀貨台（鍵盤 ↑↓+Enter、異常回報、出貨流轉）；三角色 RBAC 三層（路由守衛／`<Can>` 元件／欄位遮罩）；商品管理與 SKU 規格矩陣表單（見 §5）；Design System 展示頁 `/design-system`；響應式版面與無障礙（axe 0 serious／critical）；站內 9 步 Demo 導覽（首次造訪自動開啟，可關閉）；Web Vitals 即時面板（純瀏覽器內量測，不外傳）。
- **Storefront**：SSG 商品列表與詳情（`generateStaticParams`、`dynamicParams=false`、ISR 3600s）、`generateMetadata`（OG/Twitter/canonical）、JSON-LD Product、sitemap/robots（由 `NEXT_PUBLIC_ALLOW_INDEXING` 控制，預設 `noindex`）、規格選擇器（缺貨/停用標示）、購物車計數 mock、`next/image` 本機圖最佳化、頁尾以 `NEXT_PUBLIC_ADMIN_URL` 動態連往後台（不再寫死 port 3000）。未上架商品 404。
- **品質證據**：Vitest 155 個（admin 136 + storefront 19）、Playwright E2E 55 個（含主流程、商品流程、損壞草稿回歸、失敗回滾、重連補送、axe 無障礙、響應式、Demo 導覽、Web Vitals、SEO 等）、lint 0 warning（`--max-warnings=0`，出現 warning 就失敗）；GitHub Actions CI（[.github/workflows/ci.yml](../.github/workflows/ci.yml)：`quality`、`e2e`、`docker` amd64 build＋smoke、`lighthouse` 6 URL × 3 次；另含 [.github/workflows/secret-scan.yml](../.github/workflows/secret-scan.yml) gitleaks 掃描）；Dockerfile + docker-compose（admin + storefront，linux/arm64 本機與 CI amd64 皆已實測，非 root uid 1000）；ADR×5；[AGENTS.md](../AGENTS.md)、[docs/ai-workflow.md](ai-workflow.md)。
- **CDN Lighthouse lab 實測**（2026-12-31，Mac 本機對 Vercel CDN 量測，Lighthouse 13.9.0 mobile 預設節流，每頁 3 次取中位數，單一時段；lab data 非 field）：admin 4 頁 LCP 909–926 ms、CLS 0、無障礙 1、效能 0.99–1；storefront 2 頁 LCP 1302–1305 ms、CLS 0、無障礙 1、效能 0.89–1。First Load JS 預算（Modern gzip，`scripts/measure-first-load-js.mjs`，2027-01-01 乾淨重建後實測）：admin ≤ 220 kB（實測 163.7–215.6 kB，7 路由）、storefront ≤ 155 kB（實測 144.1–146.1 kB，2 路由）。細節與原始報告：[docs/performance-budget.md](performance-budget.md)、`docs/lighthouse/*-mobile-median-cdn-2026-12-31.json`。
- **環境變數**：見 [.env.example](../.env.example)（`NEXT_PUBLIC_STOREFRONT_URL`、`NEXT_PUBLIC_ADMIN_URL`、`NEXT_PUBLIC_ALLOW_INDEXING`）。

**尚未實作（第二階段）**：行銷活動、會員管理、庫存總覽模組；Storybook；真實後端串接（REST 分頁、真實 WebSocket、後端權限驗證、真實 WMS 整合）；真實使用者 field CWV / INP（CrUX / RUM）。

**版本控制**：`main` 是對外發佈版本，只由專案負責人推送。

## 3. 怎麼跑、怎麼驗證

需求：Node.js ≥ 20、pnpm 10（`corepack enable` 後依 `packageManager` 自動使用 pnpm 10.15.0）。

```bash
pnpm install
pnpm dev                              # admin http://localhost:3000 + storefront http://localhost:3001
pnpm build                            # production build（Turborepo 全 workspace）
pnpm format:check                     # Prettier 格式檢查
pnpm typecheck                        # 全 workspace
pnpm lint
pnpm test                             # Vitest（admin 136 + storefront 19）
pnpm test:e2e                         # Playwright E2E（55 個；需先 build + playwright install chromium）
pnpm lhci                             # Lighthouse CI（6 URL × 3 次；需先啟動 :3500 / :3501）
node scripts/measure-first-load-js.mjs # Next 16 First Load JS 預算量測（Modern gzip）
docker compose up --build             # admin（3000）+ storefront（3001）容器化（可用 ADMIN_PORT / STOREFRONT_PORT 覆寫）
```

交付前必跑（AGENTS.md 規定）：`pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`，動到頁面或互動流程再加 `pnpm test:e2e`。改功能時同步更新 README、相關 ADR 與本文件。

## 4. 架構與關鍵檔案

```text
commerceops-console/
├─ apps/admin/src/
│  ├─ app/            # / 儀表板、/orders、/products、/products/[id]、/products/new、/picking、/design-system
│  ├─ components/     # AppShell、Providers、Can、SalesChart、ChannelChart、StatusBadge、DemoGuide、WebVitals*
│  │  └─ product/     # ProductForm、SkuMatrixTable、DimensionEditor
│  ├─ lib/            # queries（React Query）、optimistic-rollback、realtime-sync、rbac、
│  │                  # sku-matrix（純函式）、product-schema（Zod）、product-draft、analytics、demo-guide、site-config
│  ├─ store/          # useAppStore（Zustand，只管 client state）
│  ├─ __tests__/      # 13 個單元／元件測試檔（Vitest + RTL）
│  └─ e2e/            # 18 個 Playwright E2E 規格檔（含 axe 無障礙、響應式、失敗與重連情境）
├─ apps/storefront/src/
│  ├─ app/            # / 列表、/products/[id] 詳情、sitemap.ts、robots.ts、not-found
│  ├─ components/     # SiteHeader、ProductCard、ProductPurchase（client 邊界）、CartProvider、WebVitals*
│  └─ lib/            # catalog（server 目錄存取）、selection（規格選擇純函式）、site-config
├─ packages/ui/src/   # tokens、contrast、基礎元件、web-vitals/（即時面板）
├─ packages/api-client/src/index.ts # 型別、CommerceApi/RealtimeClient/StorefrontCatalog 介面 + mock 實作、種子資料
├─ docs/adr/          # 0001 Monorepo、0002 狀態管理、0003 商品表單、0004 Storefront SSG/SEO、0005 即時重連補送
├─ docs/performance-budget.md       # 效能預算、First Load JS、CDN Lighthouse 實測、Lighthouse CI 守門
├─ docs/ai-workflow.md              # AI 輔助開發流程、人機分工與去識別化規格書範例
└─ AGENTS.md          # AI 協作規範與 review checklist（具約束力，先讀）
```

### 狀態分工（核心設計，不可違反）

| 狀態種類     | 工具                  | 放什麼                                                                            |
| ------------ | --------------------- | --------------------------------------------------------------------------------- |
| Server state | React Query           | 訂單資料集 `['orders']` 單一快取；KPI、揀貨佇列由同一份快取衍生，不複製到 Zustand |
| Client state | Zustand               | 角色、側欄、toast、模擬開關、連線狀態、未讀數                                     |
| URL state    | search params         | 訂單篩選（狀態/關鍵字）                                                           |
| 表單狀態     | React Hook Form + Zod | 商品表單，schema 即型別來源                                                       |

即時事件寫入 React Query 快取並以 `order.id` 去重；mutation 預設樂觀更新＋局部還原（僅當快取中該筆訂單仍等於樂觀值時才還原，保留進行中其他寫入，參考 `src/lib/queries.ts` 與 `src/lib/optimistic-rollback.ts`）。權限一律走 `can(role, ...)` / `<Can>`，不要在頁面硬編碼 `role === "ops"`。顏色用既有 token，訂單狀態色票全站一致（待付款 amber、已付款 blue、揀貨中 violet、已出貨 emerald、已取消 slate）。新增功能先在 api-client 定義介面，再寫 mock，最後接 UI。

### Mock 邊界（換真實後端要改什麼）

- `CommerceApi` / `RealtimeClient` / `StorefrontCatalog` 介面比照真實 REST/WebSocket；換後端只換實作。
- `fetchOrders()` 一次回 10,000 筆是為了示範虛擬捲動；真實環境改 server-side 篩選+分頁。
- 庫存模型簡化：庫存量存在每筆訂單品項快照中，非獨立庫存主檔；真實環境應由後端庫存服務負責鎖定與扣減。
- RBAC 是前端 demo 切換；真實環境權限由後端 token claims 下發且 API 逐一驗證。
- WebSocket 模擬器的 `pushNow()` / `simulateDisconnect()` 是 demo 專用方法；事件紀錄僅存記憶體（上限 500 筆）。
- admin 與 storefront 各自 mock DB 不共享：後台改商品不反映前台。真實環境共用後端 + `revalidatePath/Tag` 失效 SSG（ADR-0004）。
- 商品圖片是本機產生的 mock 佔位圖（標示 MOCK IMAGE），表單圖片只做本機預覽不真上傳。

## 5. 商品 SKU 矩陣表單（最複雜的部分，改它先讀 ADR-0003）

- 最多 3 個規格維度，值以 tag 輸入；維度/值變動時以組合 key 重新展開笛卡兒積，**既有組合的價格/庫存/編碼/啟用必須保留**（`lib/sku-matrix.ts` 純函式，單元測試守護）。新增/刪除整個維度視為新組合、價格回預設，是刻意取捨。
- React Hook Form + Zod 跨列驗證（重複編碼、負庫存等錯誤指到具體列）；批次填價/填庫存；草稿 debounce 800ms 自動保存 localStorage、還原提示、dirty 離開攔截；儲存走 mock API 並沿用「模擬 API 失敗」開關。
- **已知坑（已修，不要退化）**：`dimensions[].values`、`skus[].values`、`skus[].key` 是表單未註冊欄位，RHF 在 field array 增刪/reset/HMR 轉換中途可能回傳缺這些欄位的暫態物件；草稿若直接寫入 callback 傳入的 DeepPartial 也會缺欄位。曾造成三個 crash（`sku.values.length`、React key 重複/缺失、`dim.values.map`）。現行實作與防禦：維度改用 `useWatch`、草稿自動保存改用 `form.subscribe`，且存草稿時改讀 `getValues()` 完整值；還原前 `lib/product-draft.ts` 結構正規化修復（缺 values 由 key 拆回、重複 key/規格值去重、整段損壞依維度重展開）；矩陣純函式與表格渲染對缺欄位防禦；維度 effect 偵測到暫態缺欄位就跳過本輪，避免矩陣被誤清。回歸測試在 `__tests__/product-draft.test.ts`、`__tests__/sku-matrix.test.ts` 與 E2E 損壞草稿案例，改表單邏輯時不可移除。
- 注意草稿不能用 Zod schema 整份驗證：編輯中途的草稿本來就可能不合法（空維度名、價格 0），只能修結構、不能丟棄使用者未完成的工作。

## 6. 效能與品質現況

- 預算、First Load JS 量測、CDN Lighthouse 實測與 Lighthouse CI 守門詳見 [docs/performance-budget.md](performance-budget.md)。
- CI 已於 GitHub Actions 實際運作：[.github/workflows/ci.yml](../.github/workflows/ci.yml) 包含 `quality`（format/typecheck/lint/test/build）、`e2e`、`docker`（amd64 build＋smoke＋非 root 驗證）、`lighthouse`（6 URL × 3 次中位數守門）；另含 [.github/workflows/secret-scan.yml](../.github/workflows/secret-scan.yml)（gitleaks）。
- 後續優化方向（尚未實作）：訂單頁改 server-side 分頁或 Web Worker 篩選、storefront LCP 圖片 preload `fetchpriority=high`、bundle analyzer 報告、真實流量後以 CrUX / RUM 收集 field CWV 與 INP。

## 7. 接手工作守則

1. 先讀 [AGENTS.md](../AGENTS.md)，其規範優先於個人偏好；本文件與 AGENTS.md 衝突時以 AGENTS.md 為準。
2. 不要把 mock 包裝成真實成果，不要拿掉 mock/lab data 標示，不要宣稱未實測的數字。
3. 不要新增真實金流、物流、第三方追蹤或把資料送出本機的整合，除非任務明確要求。
4. 狀態邊界不可違反（§4 表格）；新邏輯優先抽純函式到 `lib/` 或 api-client 再寫測試。
5. 改完必跑 §3 驗證指令；文件（README/ADR/效能）同步更新，完成度誠實標示。
6. 交付修正版檔案時注意開發者可能以 dev server + HMR 檢視，表單狀態可能殘留損壞形狀；涉及表單形狀的修復要考慮舊草稿/舊狀態的相容（參考 §5 防禦模式）。

## 8. 建議下一步（依價值排序，未經使用者拍板不要自行擴大範圍）

1. 第二階段候選：Storybook、行銷活動／會員管理／庫存總覽模組、真實後端與 WMS 串接。
