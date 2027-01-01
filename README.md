# CommerceOps Console

電商營運中台作品集：以 Next.js Monorepo 串聯營運後台（Admin）、WMS 揀貨台與 SSG 消費者前台（Storefront），用一條「即時接單 → 鎖庫存 → 揀貨 → 出貨 → KPI 更新」的完整垂直流程，加上 SKU 規格矩陣表單與 Design System 展示頁，呈現前端架構、即時狀態、表單工程、權限、SEO、效能與測試實踐。

[![CI](https://github.com/isbrian/commerceops-console/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/isbrian/commerceops-console/actions/workflows/ci.yml)

> **誠實標示**：這是前端架構展示專案。所有訂單、商品、庫存與即時推播皆為**合成資料（mock）**，不連任何真實後端、金流或物流；所有 Lighthouse 數據皆為 **lab 數據**，非真實使用者（field）CWV。詳見下方「[誠實邊界](#誠實邊界)」。

---

## 線上 Demo 與畫面預覽

部署於 Vercel production（`main` 分支；兩站皆預設 `noindex`，`NEXT_PUBLIC_ALLOW_INDEXING` 未設定）：

- **Admin 營運後台＋WMS 揀貨台**：[https://commerceops-console.vercel.app](https://commerceops-console.vercel.app)
- **Storefront 消費者前台（SSG + ISR）**：[https://commerceops-storefront.vercel.app](https://commerceops-storefront.vercel.app)

> 首次進入 Admin 會自動開啟 9 步站內 Demo 導覽（可隨時關閉或重新開啟）；左下角提供即時 Web Vitals 面板（純瀏覽器內量測，不回傳外部）。

### 畫面截圖（桌機 1440×900 ／ 手機 390×844）

| 畫面            | 桌機（1440×900）                                                       | 手機（390×844）                                                       |
| --------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Admin 儀表板    | ![Admin 儀表板桌機版](docs/screenshots/admin-dashboard-desktop.png)    | ![Admin 儀表板手機版](docs/screenshots/admin-dashboard-mobile.png)    |
| Admin 訂單管理  | ![Admin 訂單管理桌機版](docs/screenshots/admin-orders-desktop.png)     | ![Admin 訂單管理手機版](docs/screenshots/admin-orders-mobile.png)     |
| Storefront 首頁 | ![Storefront 首頁桌機版](docs/screenshots/storefront-home-desktop.png) | ![Storefront 首頁手機版](docs/screenshots/storefront-home-mobile.png) |

---

## 5 分鐘導覽

以下 9 步與站內 Demo 導覽（[demo-guide.ts](apps/admin/src/lib/demo-guide.ts)，首次造訪 Admin 自動開啟，可隨時關閉）完全一致：

1. **即時接單**（Admin `/`）：按頂欄「立即模擬新訂單」，觀察 KPI、通知與訂單未讀徽章同步更新。
2. **斷線重連與補送**（Admin `/`）：按「模擬斷線 10 秒（補送示範）」或模擬斷線再重連，觀察指數退避倒數、自動補送與去重。
3. **RBAC 切角色**（Admin `/`）：切換頂欄「角色」為倉管或唯讀，觀察側欄權限、路由守衛與金額／電話遮罩。
4. **鎖庫存失敗回滾**（Admin `/orders`）：勾選「模擬 API 失敗」後鎖定一筆已付款未鎖定訂單，觀察樂觀更新失敗後的局部還原（不覆蓋其他進行中訂單寫入）。
5. **WMS 揀貨出貨**（Admin `/picking`）：在揀貨台選擇任務，以 `↑` `↓` 與 `Enter` 逐項確認品項（或回報缺貨／破損異常）後完成出貨。
6. **SKU 矩陣**（Admin `/products/prod-tee`）：在商品編輯頁新增規格值，觀察矩陣展開保留既定價格／庫存／編碼、批次填值與跨列驗證。
7. **Design System 與資料視覺化**（Admin `/design-system`）：造訪 Design System 展示頁，檢視共用 token、對比度檢查與圖表元件。
8. **Web Vitals 面板**（左下角 `CWV` 徽章）：展開左下角的 Web Vitals 徽章，檢視目前瀏覽器的即時效能指標（純瀏覽器內量測，不外傳）。
9. **Storefront 前台**（[Storefront Demo](https://commerceops-storefront.vercel.app)）：開啟新分頁瀏覽 SSG 消費者前台與商品規格選擇器（缺貨／停用標示、購物車計數 mock）。

---

## 架構

```mermaid
flowchart TB
  subgraph Apps["apps/（可部署應用）"]
    Admin["apps/admin<br/>Next.js 16 App Router（CSR）<br/>儀表板／訂單／商品／WMS 揀貨／Design System"]
    Storefront["apps/storefront<br/>Next.js 16 App Router（SSG + ISR 1h）<br/>商品列表／商品詳情／SEO／JSON-LD"]
  end

  subgraph Packages["packages/（共享內部套件）"]
    UI["packages/ui<br/>Design System Tokens／基礎元件／Web Vitals 面板"]
    API["packages/api-client<br/>CommerceApi／RealtimeClient／StorefrontCatalog<br/>型別介面＋合成 Mock 實作"]
    Config["packages/config<br/>共用 TypeScript 設定"]
  end

  Admin --> UI
  Admin --> API
  Admin --> Config
  Storefront --> UI
  Storefront --> API
  Storefront --> Config
```

### 狀態分工（核心設計）

| 狀態種類     | 工具                  | 放什麼                                                                                 |
| ------------ | --------------------- | -------------------------------------------------------------------------------------- |
| Server state | React Query           | 訂單資料集（`['orders']` 單一快取）；KPI、揀貨佇列都從同一份快取衍生，不複製進 Zustand |
| Client state | Zustand               | 角色、側欄、toast、模擬開關、連線狀態、未讀數                                          |
| URL state    | search params         | 訂單篩選（狀態／關鍵字），可分享連結、可回上一頁                                       |
| 表單狀態     | React Hook Form + Zod | 商品與 SKU 規格矩陣表單，Zod schema 即型別來源                                         |

- **即時事件**：WebSocket 模擬器事件直接寫入 React Query 快取並以 `order.id` 去重，斷線重連先依 cursor 補送再沖刷即時事件（見 [ADR-0005](docs/adr/0005-realtime-reconnect.md)）。
- **樂觀更新＋局部還原**：鎖庫存與出貨採樂觀更新；API 失敗時僅還原快取中仍等於本次樂觀值的訂單，保留進行中由即時事件或其他操作寫入的更新，不再整份覆寫（見 [ADR-0002](docs/adr/0002-state-management.md)）。

---

## 誠實邊界

- **合成 Mock 資料**：所有訂單、商品、金額、庫存與推播皆由 `packages/api-client` 合成，不接真實後端、金流、物流或真實 WMS。Admin 與 Storefront 是兩個獨立應用，各自持有獨立的 mock DB，後台編輯商品不會同步到前台（真實環境由共用後端＋`revalidatePath`／`revalidateTag` 處理，見 [ADR-0004](docs/adr/0004-storefront-ssg-seo.md)）。
- **Lab 與 Field 數據之分**：本文件與 `docs/performance-budget.md` 的 Lighthouse 數據皆為 **lab 數據**，不代表真實使用者（field）CrUX / RUM 表現，且 lab 無法量測 INP。站內左下角 Web Vitals 面板顯示的是訪客當下瀏覽器的即時量測，資料僅留在瀏覽器內、不傳送至任何外部服務。
- **庫存模型簡化**：庫存數目前存在每筆訂單品項的快照欄位中，並非獨立庫存主檔；鎖定與扣減邏輯為前端互動示範，真實系統應由後端庫存服務負責一致性與併發控制。
- **尚未實作（第二階段）**：行銷活動、會員管理、庫存總覽模組、Storybook、真實後端與 WMS 串接、真實流量 field CWV / INP。

---

## 品質證據

### 自動化測試與 CI

- **單元／元件測試**：Vitest **155** 個（admin 136＋storefront 19）。
- **E2E 與無障礙測試**：Playwright **55** 個（含主流程、商品表單與損壞草稿回歸、失敗回滾、斷線重連補送、響應式版面、Demo 導覽、Web Vitals、SEO 與 `@axe-core/playwright` 無障礙檢查 0 serious／critical）。
- **Lint**：ESLint 全 workspace 通過，0 warning；lint 指令帶 `--max-warnings=0`，出現任何 warning 都會失敗（本機與 CI 相同）。
- **GitHub Actions CI**（[.github/workflows/ci.yml](.github/workflows/ci.yml)）：
  - `quality`：`format:check`、`typecheck`、`lint`、`test`、`build`
  - `e2e`：production build＋Playwright 55 個 E2E
  - `docker`：`linux/amd64` 映像建置、admin＋storefront smoke test 與非 root 使用者驗證
  - `lighthouse`：6 URL × 3 次中位數斷言（LCP ≤ 2500 ms、CLS ≤ 0.1、Accessibility = 100 為 `error`；Performance ≥ 0.85 為 `warn`）
  - 另設 [.github/workflows/secret-scan.yml](.github/workflows/secret-scan.yml) 以 gitleaks 掃描全歷史密鑰。
- **Docker 實測**：除 CI 的 `linux/amd64` build＋smoke 外，亦於本機 `linux/arm64`（Docker 29.10.1）實測通過：`node:24.22.2-alpine` 釘選 digest、映像各 221 MB、非 root `uid 1000`、`next/image` AVIF 運作正常。

### First Load JS 預算（Modern Gzip）

使用 [scripts/measure-first-load-js.mjs](scripts/measure-first-load-js.mjs) 量測 Next.js 16.5.3 Turbopack 乾淨建置（排除 `<script noModule>` 舊瀏覽器 polyfill；2027-01-01 乾淨重建後量測），完整 9 路由數據與升級基線對照見 [docs/performance-budget.md](docs/performance-budget.md)：

- **Admin**：預算 ≤ 220 kB，2027-01-01 實測 164.0–216.3 kB（7 個路由全達標）
- **Storefront**：預算 ≤ 155 kB，2027-01-01 實測 144.2–146.1 kB（2 個路由全達標）

### CDN Lighthouse Lab 實測（2026-12-31，Vercel production）

> **量測條件**：2026-12-31，在 Mac 本機對 Vercel CDN 量測，Lighthouse 13.9.0 mobile 預設節流，每個 URL 3 次取中位數，單一時段；是 **lab 數據**，不是真實使用者（field）數據。

| URL                             | LCP 中位數 | CLS | 效能分數（3 次） | 無障礙 | 出處（原始 JSON）                                                                                                              |
| ------------------------------- | ---------- | --- | ---------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------ |
| admin `/`                       | 912 ms     | 0   | 0.99／1／1       | 1      | [admin-dashboard-mobile-median-cdn-2026-12-31.json](docs/lighthouse/admin-dashboard-mobile-median-cdn-2026-12-31.json)         |
| admin `/orders`                 | 926 ms     | 0   | 1／1／1          | 1      | [admin-orders-mobile-median-cdn-2026-12-31.json](docs/lighthouse/admin-orders-mobile-median-cdn-2026-12-31.json)               |
| admin `/products/prod-tee`      | 910 ms     | 0   | 1／1／1          | 1      | [admin-product-edit-mobile-median-cdn-2026-12-31.json](docs/lighthouse/admin-product-edit-mobile-median-cdn-2026-12-31.json)   |
| admin `/design-system`          | 909 ms     | 0   | 1／1／1          | 1      | [admin-design-system-mobile-median-cdn-2026-12-31.json](docs/lighthouse/admin-design-system-mobile-median-cdn-2026-12-31.json) |
| storefront `/`                  | 1305 ms    | 0   | 0.89／1／1       | 1      | [storefront-home-mobile-median-cdn-2026-12-31.json](docs/lighthouse/storefront-home-mobile-median-cdn-2026-12-31.json)         |
| storefront `/products/prod-tee` | 1302 ms    | 0   | 1／1／1          | 1      | [storefront-product-mobile-median-cdn-2026-12-31.json](docs/lighthouse/storefront-product-mobile-median-cdn-2026-12-31.json)   |

---

## 怎麼跑

需求：Node.js ≥ 20、pnpm 10（`corepack enable` 後會依 `packageManager` 欄位自動使用 pnpm 10.15.0）。

```bash
pnpm install
pnpm dev                              # 同時啟動 admin (:3000) 與 storefront (:3001)
```

常用驗證與工具指令：

```bash
pnpm build                            # production build（Turborepo 全 workspace）
pnpm format:check                     # Prettier 格式檢查
pnpm typecheck                        # 全 workspace 型別檢查
pnpm lint                             # ESLint
pnpm test                             # Vitest（155 個測試）
pnpm test:e2e                         # Playwright E2E（需先 pnpm build 並安裝 chromium）
pnpm lhci                             # Lighthouse CI（需先啟動 :3500 與 :3501）
node scripts/measure-first-load-js.mjs # 量測 Next 16 First Load JS（Modern gzip）
docker compose up --build             # 容器化啟動 admin (:3000) + storefront (:3001)
```

### 環境變數

完整範例見 [.env.example](.env.example)（皆為公開設定，禁止放入 secrets）：

| 變數名稱                     | 預設值                  | 用途                                                                                  |
| ---------------------------- | ----------------------- | ------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_STOREFRONT_URL` | `http://localhost:3001` | Storefront 公開網址（用於 canonical／OG／JSON-LD／sitemap／robots 與 Admin 連往前台） |
| `NEXT_PUBLIC_ADMIN_URL`      | `http://localhost:3000` | Admin 後台公開網址（用於 Storefront 頁尾連往後台）                                    |
| `NEXT_PUBLIC_ALLOW_INDEXING` | `false`                 | Storefront 搜尋引擎索引開關；僅設為 `"true"` 時開放索引，未設定或其他值皆為 `noindex` |

---

## AI 協作

本專案將 AI 輔助開發制度化為可稽核的工程流程：

- [AGENTS.md](AGENTS.md)：專案邊界、狀態管理與元件規則、人機協作分工、Review Checklist 與交付前必跑指令。
- [docs/ai-workflow.md](docs/ai-workflow.md)：從工單、規格書、派工、三層驗收到 CI 與人工發佈的 Mermaid 流程圖、角色邊界，以及一份去識別化的規格書範例。

---

## 技術選型速記

Next.js 16.5（App Router）・React 19.3・TypeScript 5.9（strict）・Tailwind CSS 3.4・TanStack Query 5・Zustand 5・TanStack Virtual 3・React Hook Form 7 + Zod 4・Vitest 5 + React Testing Library・Playwright 1.66 + axe-core・Lighthouse CI・Turborepo 2.11・pnpm 10。

---

## 授權

本專案採 MIT License 授權，詳見 [LICENSE](LICENSE)。
