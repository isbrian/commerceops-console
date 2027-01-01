# ADR-0004：Storefront SSG / ISR / SEO 與資料邊界

狀態：已採用（2026-12-29）

## 背景

專案同時有電商前後台：admin 是營運後台（CSR 為主、即時狀態），
storefront 是消費者前台，需求完全不同——SEO、首屏速度、分享預覽（OG）、
搜尋引擎結構化資料。兩者共用 Design System 與商品資料模型，
但渲染策略必須分開決策，不能把後台的 CSR 做法複製到前台。

## 決策

### 1. 逐頁渲染策略

| 頁面                      | 策略                                                     | 理由                                                                |
| ------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------- |
| 首頁商品列表 `/`          | SSG + ISR 1h                                             | 目錄變動頻率低，靜態 HTML 換最佳 LCP 與可索引性                     |
| 商品詳情 `/products/[id]` | SSG（`generateStaticParams` 預渲染全部上架商品）+ ISR 1h | 商品頁是 SEO 主戰場；`dynamicParams=false`，不存在/未上架直接 404   |
| 規格選擇、數量、購物車    | Client Component（`ProductPurchase`、`CartProvider`）    | 互動只切這一小塊，頁面其餘內容維持靜態；client 只收到單一商品 props |
| sitemap / robots          | `sitemap.ts` / `robots.ts` 靜態產生                      | 與 SSG 範圍一致：只含上架商品，下架不進 sitemap                     |
| admin 全部頁面            | CSR + React Query（既有）                                | 即時推播、權限切換、樂觀更新，SEO 無意義，靜態化反而有害            |

不用 SSR 的理由：商品資料不需要「每次請求即時」，SSR 只增加 TTFB 與伺服器成本，
SEO 效果與 SSG 相同。真正需要 SSR 的是個人化頁面（會員專屬價、即時庫存結帳），
本專案沒有這類頁面。

### 2. ISR 與商品更新失效

- `revalidate = 3600`：最長一小時的資料延遲，對價格/庫存展示可接受。
- 真實環境：後台改商品（改價、上下架）時，API 層應觸發
  `revalidatePath('/products/[id]')` / `revalidateTag('products')` 主動失效，
  不必等 ISR 到期；下架商品同時從 sitemap 消失（sitemap 同步 revalidate）。
- mock 邊界：admin 與 storefront 是兩個獨立 process，各自的 mock DB 不共享，
  後台改的商品不會反映到 storefront。真實環境兩者讀同一後端，此問題不存在；
  本專案誠實標示，不假裝跨 app 即時同步。

### 3. SEO：metadata 與 JSON-LD

- `generateMetadata` 逐商品產生 title / description / canonical / Open Graph / Twitter Card，
  `metadataBase` 由 `NEXT_PUBLIC_STOREFRONT_URL` 決定（部署時覆寫，本機預設 localhost:3001）；
  索引開關由 `NEXT_PUBLIC_ALLOW_INDEXING` 控制，預設 `false`（`robots.txt` 一律 disallow 且 `noindex, nofollow`），避免 demo 假商品被搜尋引擎收錄，僅在明確設為 `"true"` 時開放索引。
- JSON-LD `Product` + `AggregateOffer`（TWD、低/高價、可售數、InStock/OutOfStock），
  讓搜尋引擎能顯示價格與庫存狀態。資料為 mock，頁面有標示。
- `lang="zh-Hant-TW"`、麵包屑、語意化 heading 階層。

### 4. 資料邊界：server-safe 目錄介面

- api-client 新增 `StorefrontCatalog` 介面（同步、唯讀、只回上架商品），
  先介面再 mock 實作，符合 AGENTS.md 規範。
- 只能在 Server Component / `generateStaticParams` / sitemap 使用；
  client component 只 import 型別（type-only）與純函式（`lib/selection.ts`），
  mock DB 不進 client bundle（Next 15.5 實測 113 kB；升級 Next 16.5 後改由 `scripts/measure-first-load-js.mjs` 量測為 145.6 kB，增幅來自框架與 React 19.3 runtime，詳見 `docs/performance-budget.md`）。
- 規格選擇邏輯（組合對應、缺貨/停用判斷、預設選第一個可售組合）抽純函式並單元測試。

### 5. 圖片與 CLS

- 商品圖本機資產（程式產生的 mock 佔位圖，不外連圖床），`next/image` 產生
  AVIF/WebP 與響應式 srcset；`sizes` 依版面宣告，首屏圖 `priority`、其餘 lazy。
- 圖片容器固定 `aspect-[4/3]`，載入前後版面不跳動（CLS 防護）。
- 字型走系統字體堆疊，不下載 webfont（與 admin 一致）。

## 已知取捨

- 購物車只計數 + toast，不做結帳（無金流，符合專案邊界）。
- Lighthouse / Core Web Vitals 實測邊界：已完成 Vercel CDN lab 量測（2026-12-31，Lighthouse 13.9.0 mobile 3 次中位數：storefront `/` LCP 1305 ms、CLS 0、無障礙 1；`/products/prod-tee` LCP 1302 ms、CLS 0、無障礙 1，原始報告見 `docs/lighthouse/storefront-*-mobile-median-cdn-2026-12-31.json`）與 GitHub Actions Lighthouse CI 守門；此為 lab 數據，非真實使用者 field CWV / INP（見 `docs/performance-budget.md`）。
