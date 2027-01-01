# 效能預算

原則：預算先定、量測後寫實測值；目標值與實測值分開標，不宣稱未量測的數字。

## 預算（目標值）

| 指標                            | 目標                                                                      | 量測方式                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 後台各路由 First Load JS        | ≤ 220 kB（Modern Gzip；2026-12-30 由專案負責人依實測重訂，原預算 200 kB） | `node scripts/measure-first-load-js.mjs`（HTML `<script src>` gzip level 9，排除 `noModule`，見下節） |
| Storefront 各路由 First Load JS | ≤ 155 kB（Modern Gzip；2026-12-30 由專案負責人依實測重訂，原預算 130 kB） | `node scripts/measure-first-load-js.mjs`（HTML `<script src>` gzip level 9，排除 `noModule`，見下節） |
| LCP                             | ≤ 2.5s                                                                    | Lighthouse lab（mobile preset，中位數）                                                               |
| CLS                             | ≤ 0.1                                                                     | Lighthouse lab（mobile preset，中位數）                                                               |
| 萬筆訂單列表捲動                | 只 render 可視列（虛擬捲動）                                              | TanStack Virtual，overscan 12                                                                         |

## 最新量測（2027-01-01）

2027-01-01 乾淨重建後以 [measure-first-load-js.mjs](../scripts/measure-first-load-js.mjs) 量測全站 9 個路由（Next.js 16.5.3 Turbopack，Modern Gzip，上限 admin ≤ 220 kB、storefront ≤ 155 kB）：

| 應用       | 路由                      | First Load JS（Modern Gzip） | 預算上限 | 預算判定 |
| ---------- | ------------------------- | ---------------------------- | -------- | -------- |
| Admin      | `/` 儀表板                | 165.8 kB                     | ≤ 220 kB | 達標     |
| Admin      | `/orders` 訂單管理        | 170.1 kB                     | ≤ 220 kB | 達標     |
| Admin      | `/picking` WMS 揀貨台     | 164.4 kB                     | ≤ 220 kB | 達標     |
| Admin      | `/products` 商品列表      | 164.0 kB                     | ≤ 220 kB | 達標     |
| Admin      | `/products/prod-tee` 編輯 | 216.3 kB                     | ≤ 220 kB | 達標     |
| Admin      | `/products/new` 新增商品  | 216.2 kB                     | ≤ 220 kB | 達標     |
| Admin      | `/design-system` 展示頁   | 167.7 kB                     | ≤ 220 kB | 達標     |
| Storefront | `/` 商品列表              | 144.2 kB                     | ≤ 155 kB | 達標     |
| Storefront | `/products/prod-tee` 詳情 | 146.1 kB                     | ≤ 155 kB | 達標     |

**相對 2026-12-30 升級基線的增量來源**：Admin 各路由較升級當時增加約 5.5–6.7 kB（另新增 `/design-system`），主要來自全站共用功能——Web Vitals 掛載殼、Demo 導覽掛載與狀態檢查、WebSocket 自動重連與事件補送邏輯、兩站互連與環境設定；Storefront 維持在 144.2–146.1 kB（較升級基線增加 0.3–0.5 kB），全部 9 個路由皆在預算內。

## 升級基線實測（2026-12-30，Next.js 16.5.3 乾淨重建升級前後對照）

### 量測方法變更說明

Next.js 16.5.3 預設改用 Turbopack，**`next build` 輸出不再顯示 Route Size 與 First Load JS 欄位**。
因此新增 [measure-first-load-js.mjs](../scripts/measure-first-load-js.mjs)（只用 Node 標準庫，零新增依賴）：

1. 啟動前先檢查各 app 的 `.next/static/chunks/` 是否同時存在 `turbopack-` 與 `webpack-` runtime；若混雜則印出警告並以 `exit 2` 終止。
2. 啟動 `next start` production server，抓取各路由 HTML。
3. 解析 HTML 中指向 `/_next/static/` 的 `<script src>`（去重）。
4. 自 `.next/static/` 讀取對應檔案，以 `zlib.gzipSync(..., { level: 9 })` 計算壓縮後大小並加總。
5. 以 **Modern Gzip（排除 `<script noModule>` 舊瀏覽器 polyfill 38.5 kB，現代瀏覽器不會下載）** 作為預算判定依據，**All Gzip（含 `noModule`）** 僅列作參考；任何路由超標時以 `exit 1` 結束，可供 CI 守門。
6. **與 Next 15 `next build` 口徑差異**：於升級前（Next 15.5.4）以同腳本對照，腳本 Modern Gzip 減去 `next build` 輸出介於 **−0.4 到 +5.6 kB**（例如 `/orders` 130.5 kB 對 125 kB、`/picking` 125.6 kB 對 120 kB、storefront `/` 109.7 kB 對 110 kB）。主因是 `next build` 的數字經過四捨五入且僅統計 Next 內部追蹤的初始 chunk，兩者口徑不完全相同，故升級前後比較以同腳本量測為準。

### 量測環境

- **以 Node 官方建置版為準**：GitHub Actions 的 `actions/setup-node` 亦會下載官方建置版。下表 Next 16.5.3 的實測數字是以官方建置 **Node v24.22.2（zlib `1.3.2.1-motley`）** 量測。
- **不同 zlib 實作的壓縮差異**：同一份乾淨建置產物（Raw 大小完全相同），不同 zlib 實作的 gzip level 9 結果會相差約 **0.3–0.5%**。2026-12-30 實測：Homebrew Node（zlib `1.2.12`）比官方建置小 **0.4–0.9 kB**（例如 admin `/` 159.2 vs 159.6 kB、`/products/new` 209.5 vs 210.4 kB）。
- **升級前後基準說明**：表格中的「Next 15.5.4（腳本）」升級前欄是以 Homebrew Node（zlib `1.2.12`）量測，升級後的 Turbopack 與 webpack 兩欄是以官方建置量測；前後差值因此約有 **±1 kB** 的環境誤差，不影響「框架升級增加約 30 kB」的結論。

### 量測注意事項

本機量測前**務必先清空 `.next` 再強制重建**，不要直接沿用 turbo 快取還原的產物：

```bash
rm -rf apps/admin/.next apps/storefront/.next
pnpm exec turbo run build --force
node scripts/measure-first-load-js.mjs
```

原因：Turborepo 命中快取還原 `outputs` 時，會直接把檔案覆寫到既有的 `.next/` 目錄，**不會先清空舊產物**。2026-12-30 切換 `--webpack` 與預設 Turbopack 對照時實際發生過 `.next/static/chunks/` 同時殘留 `turbopack-` 與 `webpack-` runtime 的情況；腳本已加入前置檢查，偵測到混雜產物時會直接以 `exit 2` 擋下。

### Admin（新預算 ≤ 220 kB Modern Gzip；原預算 ≤ 200 kB）

| 路由                      | Next 15.5.4 (`next build`) | Next 15.5.4（腳本 Modern / All） | Next 16.5.3 Turbopack（Modern / All） | Next 16.5.3 webpack（Modern / All） | 預算判定（Turbopack Modern） |
| ------------------------- | -------------------------- | -------------------------------- | ------------------------------------- | ----------------------------------- | ---------------------------- |
| `/` 儀表板                | 124 kB                     | 125.9 / 164.4 kB                 | 159.6 / 198.2 kB                      | 157.2 / 195.8 kB                    | 達標                         |
| `/orders` 訂單管理        | 125 kB                     | 130.5 / 169.0 kB                 | 163.4 / 202.0 kB                      | 161.7 / 200.3 kB                    | 達標                         |
| `/picking` WMS 揀貨台     | 120 kB                     | 125.6 / 164.1 kB                 | 158.7 / 197.3 kB                      | 156.8 / 195.3 kB                    | 達標                         |
| `/products` 商品列表      | 123 kB                     | 125.4 / 163.9 kB                 | 158.5 / 197.1 kB                      | 156.5 / 195.1 kB                    | 達標                         |
| `/products/prod-tee` 編輯 | 158 kB                     | 159.7 / 198.2 kB                 | 210.4 / 249.0 kB                      | 202.1 / 240.7 kB                    | 達標                         |
| `/products/new` 新增商品  | 158 kB                     | 159.6 / 198.1 kB                 | 210.4 / 249.0 kB                      | 201.9 / 240.5 kB                    | 達標                         |

### Storefront（新預算 ≤ 155 kB Modern Gzip；原預算 ≤ 130 kB）

| 路由                      | 渲染            | Revalidate | Next 15.5.4 (`next build`) | Next 15.5.4（腳本 Modern / All） | Next 16.5.3 Turbopack（Modern / All） | Next 16.5.3 webpack（Modern / All） | 預算判定（Turbopack Modern） |
| ------------------------- | --------------- | ---------- | -------------------------- | -------------------------------- | ------------------------------------- | ----------------------------------- | ---------------------------- |
| `/` 商品列表              | ○ Static（ISR） | 1h         | 110 kB                     | 109.7 / 148.2 kB                 | 143.9 / 182.5 kB                      | 141.4 / 180.0 kB                    | 達標                         |
| `/products/prod-tee` 詳情 | ● SSG           | 1h         | 113 kB                     | 112.6 / 151.1 kB                 | 145.6 / 184.2 kB                      | 144.2 / 182.8 kB                    | 達標                         |

### 體積上升原因分析（乾淨重建 chunk 實測歸因）

1. **主因是 Next 16.5 + React 19.3 框架本身，不是 Turbopack**：在同樣使用 webpack 的條件下，所有頁面共用的純框架基準就從 Next 15.5.4 的 **102 kB** 增至 Next 16.5.3 的 **130.5 kB**（**+28.5 kB**）：
   - `react` + `react-dom`（19.1 → 19.3）：54.2 kB → 62.7 kB（**+8.5 kB**）；
   - Next client router / App Router runtime（15.5 → 16.5）：45.4 kB → 66.0 kB（**+20.6 kB**）；
   - **Storefront 光是框架基準就已超過舊的 130 kB 門檻，換任何 bundler 都回不去**（webpack 實測 storefront 為 141.4 / 144.2 kB）。
2. **Turbopack 相對 webpack 的差異**：
   - 一般路由僅多 **1.4–2.5 kB**（admin `/`, `/orders`, `/picking`, `/products` 與 storefront 兩頁）；
   - 商品表單路由多 **8.3–8.5 kB**（Turbopack 將表單相關模組打包為單一 53.0 kB chunk，webpack 拆為 14.3 + 24.8 + 8.5 kB）。
3. **乾淨重建後 Turbopack `--detail` chunk 分布**：
   - Storefront：`react`+`react-dom` chunk `70.2 kB`、Next client router `46.2 kB`、`turbopack-*.js` `4.1 kB`、共用 layout/runtime chunks（`7.6 + 8.0 + 2.0 kB`）、頁面 chunk `5.5 kB`（`/`）或 `7.2 kB`（`/products/prod-tee`）。
   - Admin：`react`+`react-dom` chunk `70.3 kB`、Next client router `44.1 kB`、`turbopack-*.js` `4.1 kB`、共用 layout/app chunks（`8.1 + 10.9 + 14.8 + 3.6 kB`）、商品表單路由專屬 chunk `53.0 kB`（RHF + `@hookform/resolvers` 7 + Zod 4）。
4. **`<script noModule>` 舊瀏覽器 polyfill**：固定 38.5 kB gzip（110.0 kB raw），現代瀏覽器不下載，已排除於 Modern Gzip 之外並保留於 All Gzip 參考欄。

**預算決策紀錄（2026-12-30）**：由專案負責人依上述乾淨重建實測拍板——保留 Next 16 預設 Turbopack，依新框架基線將預算重訂為 **admin ≤ 220 kB、storefront ≤ 155 kB**（以 Modern Gzip、gzip level 9 為準；原預算 200／130 kB）。全數 8 個路由皆通過新預算。部署至 Vercel CDN 後已於 2026-12-31 完成 Lighthouse 重新量測，結果見下節。

## CDN Lighthouse lab 實測（2026-12-31，Vercel production）

### 量測條件與誠實邊界

- **量測條件**：2026-12-31，在 Mac 本機對 Vercel CDN（部署 `main`：[commerceops-console.vercel.app](https://commerceops-console.vercel.app) 與 [commerceops-storefront.vercel.app](https://commerceops-storefront.vercel.app)）量測，Lighthouse 13.9.0 mobile 預設節流，每個 URL 3 次取中位數，單一時段。
- **誠實邊界**：此為 **lab 數據，不是真實使用者（field）數據**；單一時段、單一機器的量測無法取代跨地區、跨裝置的 CrUX / RUM field CWV，且 INP 無法在 lab 量測。站內左下角 Web Vitals 面板量測的是瀏覽器當下的即時指標，資料僅留在使用者瀏覽器內、不外傳。

### 結果（mobile，3 次取中位數）

| URL                             | LCP 中位數 | CLS | 效能分數（3 次） | 無障礙 | 原始報告                                                                                                                  |
| ------------------------------- | ---------- | --- | ---------------- | ------ | ------------------------------------------------------------------------------------------------------------------------- |
| admin `/`                       | 912 ms     | 0   | 0.99／1／1       | 1      | [admin-dashboard-mobile-median-cdn-2026-12-31.json](lighthouse/admin-dashboard-mobile-median-cdn-2026-12-31.json)         |
| admin `/orders`                 | 926 ms     | 0   | 1／1／1          | 1      | [admin-orders-mobile-median-cdn-2026-12-31.json](lighthouse/admin-orders-mobile-median-cdn-2026-12-31.json)               |
| admin `/products/prod-tee`      | 910 ms     | 0   | 1／1／1          | 1      | [admin-product-edit-mobile-median-cdn-2026-12-31.json](lighthouse/admin-product-edit-mobile-median-cdn-2026-12-31.json)   |
| admin `/design-system`          | 909 ms     | 0   | 1／1／1          | 1      | [admin-design-system-mobile-median-cdn-2026-12-31.json](lighthouse/admin-design-system-mobile-median-cdn-2026-12-31.json) |
| storefront `/`                  | 1305 ms    | 0   | 0.89／1／1       | 1      | [storefront-home-mobile-median-cdn-2026-12-31.json](lighthouse/storefront-home-mobile-median-cdn-2026-12-31.json)         |
| storefront `/products/prod-tee` | 1302 ms    | 0   | 1／1／1          | 1      | [storefront-product-mobile-median-cdn-2026-12-31.json](lighthouse/storefront-product-mobile-median-cdn-2026-12-31.json)   |

### 原始報告檔案對照（`docs/lighthouse/`）

`docs/lighthouse/` 保留兩批報告，以檔名區分：

- **現行（2026-12-31 Vercel CDN，Next.js 16.5.3，檔名含 `-cdn-2026-12-31`）**：上述 6 份 `*-mobile-median-cdn-2026-12-31.json`，為目前正式環境的對外基準。
- **歷史（2026-12-29 本機 localhost，Next.js 15.5.4，檔名不含 `-cdn-`）**：`admin-dashboard-mobile-median.json`、`admin-orders-mobile-median.json`、`admin-product-edit-mobile-median.json`、`storefront-home-mobile-median.json`、`storefront-product-mobile-median.json`、`storefront-home-desktop.json`、`storefront-product-desktop.json`。這 7 份為升級前的本機量測歷史檔案，保留作為修復紀錄與升級前後對照，不代表現行版本數據。其中 `admin-orders-mobile-median.json` 頁面文字裡的一筆 mock 電話已改成遮罩格式（與現行 mock 一致），量測數據未變動。

## 歷史實測（2026-12-29，本機 production build，Next.js 15.5.4 輸出）

| 路由                      | Route Size | First Load JS |
| ------------------------- | ---------- | ------------- |
| `/` 儀表板                | 3.05 kB    | 124 kB        |
| `/orders` 訂單管理        | 7.69 kB    | 125 kB        |
| `/picking` WMS 揀貨台     | 2.78 kB    | 120 kB        |
| `/products` 商品列表      | 2.50 kB    | 123 kB        |
| `/products/[id]` 商品編輯 | 0.30 kB    | 158 kB        |
| `/products/new` 新增商品  | 0.17 kB    | 158 kB        |
| Shared by all             | —          | 102 kB        |

（2026-12-29 SKU 矩陣表單加入後重新量測。）所有 admin 路由皆在 200 kB 預算內。

### Storefront（2026-12-29 新增，production build 輸出）

| 路由                                            | 渲染            | Route Size | First Load JS | Revalidate |
| ----------------------------------------------- | --------------- | ---------- | ------------- | ---------- |
| `/` 商品列表                                    | ○ Static（ISR） | 0.17 kB    | 110 kB        | 1h         |
| `/products/[id]` 商品詳情（4 支上架商品預渲染） | ● SSG           | 3.09 kB    | 113 kB        | 1h         |
| `/sitemap.xml`、`/robots.txt`                   | ○ Static        | 0.13 kB    | 102 kB        | 1h / —     |
| Shared by all                                   | —               | —          | 102 kB        | —          |

Storefront 路由皆在 130 kB 預算內；詳情頁 client JS 只有規格選擇/購物車互動，
mock 目錄資料不進 client bundle（server-safe `StorefrontCatalog`，見 ADR-0004）。

Admin 商品表單路由比其他頁多約 35 kB，
是 React Hook Form + Zod 的路由級成本，只在進表單頁時載入，不影響儀表板/訂單/揀貨台首屏——這正是路由級 code splitting 的取捨。（此為 build 報告數字；Lighthouse lab 實測見下節）。

## 歷史 Lighthouse lab 實測（2026-12-29，Next.js 15.5.4 本機 localhost）

### 量測條件

- Lighthouse 13.9.1（`npx lighthouse`）、Headless Chromium 140.0.7339.16（Playwright 內附）。
- Production build（`turbo run build --force`）+ production server（admin :3000、storefront :3001），localhost 量測，非 dev server。
- Mobile preset（Lighthouse 預設：Moto G Power 模擬、Slow 4G + 4× CPU throttling 的 simulated throttling），每頁跑 3 次取中位數；storefront 兩頁另加 desktop preset 各 1 次對照。
- Categories：performance、accessibility、best-practices、seo。
- 中位數那次的原始 JSON 報告在 `docs/lighthouse/`（每頁一份 mobile、storefront 另附 desktop），可查證。

### 誠實邊界

這是 **localhost lab data，不是真實使用者 field CWV**：無真實網路延遲、無 CDN、無第三方腳本，數字偏樂觀；且量測機是共享 CPU 的 VM，TBT 單次波動大（見下表範圍），中位數只能當相對守門。INP 是 field 指標，lab 量不到，本表不列、不宣稱。這組數字的定位是「用 lab 預算守門 + 預算進文件」，不是「線上 CWV 已達標」。

### 結果（mobile，中位數；TBT 附 3 次範圍）

| 頁面                                     | Perf | A11y | Best Practices | SEO | LCP   | CLS   | TBT（中位數／範圍） | FCP   | Speed Index |
| ---------------------------------------- | ---- | ---- | -------------- | --- | ----- | ----- | ------------------- | ----- | ----------- |
| Storefront 首頁 `/`                      | 99   | 100  | 100            | 100 | 0.99s | 0     | 129ms（66–212）     | 0.92s | 2.12s       |
| Storefront 商品詳情 `/products/prod-tee` | 100  | 100  | 100            | 100 | 1.02s | 0     | 26ms（24–120）      | 0.96s | 2.10s       |
| Admin 儀表板 `/`                         | 97   | 100  | 100            | 100 | 0.92s | 0     | 209ms（208–301）    | 0.92s | 2.12s       |
| Admin 訂單 `/orders`                     | 91   | 100  | 100            | 100 | 0.90s | 0.008 | 391ms（141–583）    | 0.90s | 2.26s       |
| Admin 商品編輯 `/products/prod-tee`      | 97   | 100  | 100            | 100 | 1.03s | 0.008 | 204ms（124–275）    | 1.03s | 2.19s       |

Desktop preset（各 1 次，僅對照）：storefront 首頁 Perf 100、LCP 0.26s、CLS 0、TBT 0ms；商品詳情 Perf 100、LCP 0.26s、CLS 0、TBT 0ms。

### 與預算對照

| 預算                              | 結論                                                      |
| --------------------------------- | --------------------------------------------------------- |
| Admin First Load JS ≤ 200 kB      | 達標（120–158 kB，build 報告）                            |
| Storefront First Load JS ≤ 130 kB | 達標（110–113 kB，build 報告）                            |
| LCP ≤ 2.5s（lab mobile 中位數）   | 達標（0.90–1.03s；localhost 偏樂觀，見誠實邊界）          |
| CLS ≤ 0.1（lab mobile 中位數）    | 達標（0–0.008；訂單頁修復前為 0.201，見下）               |
| 萬筆訂單只 render 可視列          | 達標（虛擬捲動；但 TBT 仍是訂單頁最弱項，見後續優化方向） |

### 量測發現與小修（修前 → 修後，皆 mobile 中位數）

第一次量測發現三類問題，當場小修後全頁重量：

1. **訂單頁 CLS 0.201（未達標）→ 0.008**：`useSearchParams` 的 Suspense fallback 只有 384px 高，hydration 換上完整內容（mobile 909px）時 footer 被推走。修法：fallback 改成與最終版面同構的骨架（標題/篩選列/表格卡同高），載入骨架也保留虛擬捲動區高度（560px）。Perf 87 → 91。
2. **Accessibility 95–96 → 100**：對比度不足（`text-slate-400` 小字 2.56:1、`text-slate-500` 在 `#f5f7fa` 背景 4.43:1、白字在 teal-600 3.74–4.33:1）與 aria-label 與可見文字不一致。修法：淺色底小字改 slate-500、頁面底色 `#f5f7fa` → `#f8fafc`（slate-500 對比 4.55:1）、主要按鈕/啟用導覽改 teal-700（白字 5.47:1）、移除商品卡與 logo 連結的多餘 aria-label（深色側欄的 slate-400 對比 6.96:1，保留）。
3. **Best Practices 96 → 100**：兩 app 都缺 favicon，console 有 404。修法：各加 `app/icon.svg`。

修後其餘頁面 Perf 與修前同級（storefront 首頁 98 → 99、詳情 100 → 100、儀表板 97 → 97、商品編輯 99 → 97，差異在 VM 量測噪聲內）；SEO 五頁皆 100（修前亦然）。

### 重現指令

```bash
pnpm build
pnpm --filter @commerceops/admin start &       # :3000
pnpm --filter @commerceops/storefront start &  # :3001
CHROME_PATH=<chromium 路徑> npx lighthouse http://localhost:3001/ \
  --only-categories=performance,accessibility,best-practices,seo \
  --output=json --output-path=report.json \
  --chrome-flags="--headless=new --no-sandbox --disable-gpu"
# desktop 對照加 --preset=desktop；每頁跑 3 次取中位數
```

## 已採用的手段

- 路由級 code splitting（App Router 預設），各頁各自載入；表單庫（RHF + Zod）只進商品表單路由。
- 銷售趨勢圖以 `next/dynamic` lazy load，不進儀表板首屏主 bundle；圖表手寫 SVG，不引圖表庫。
- 萬筆訂單虛擬捲動（TanStack Virtual），DOM 只保留可視列 + overscan。
- 不用 webfont 下載，字型走系統字體堆疊（含 Noto Sans TC fallback），避免字型造成的 CLS 與額外請求。
- workspace packages 直接吃 TS source，由 Next 統一 tree-shaking。
- Storefront SSG + ISR：商品頁 build 時預渲染，首屏是靜態 HTML；client 邊界只切規格選擇與購物車。
- 商品圖 `next/image`（AVIF/WebP、響應式 srcset、`sizes` 宣告、首屏 priority 其餘 lazy），容器固定 aspect ratio 防 CLS。
- Suspense fallback 與載入骨架保留最終版面高度（訂單頁同構骨架），避免 hydration 後容器長高造成 CLS。
- 對比度守門：淺色底小字最低 slate-500、主要按鈕 teal-700（白字 ≥ 4.5:1），Lighthouse accessibility 五頁 100。

## 後續優化方向（尚未實作）

- Admin 訂單頁主執行緒運算：萬筆合成資料產生與篩選在主執行緒，真實環境改 server-side 分頁後可大幅降低負載；或把篩選移入 Web Worker。未為了 lab 分數改架構。
- Storefront LCP 圖片 preload 缺 `fetchpriority=high`（Lighthouse lcp-discovery insight）：`next/image` priority 已設，preload 標籤未帶 fetchpriority，待確認 Next 版本行為或手動 preload。
- bundle analyzer 報告與優化前後對比。
- 真實上線流量後以 field data（CrUX / RUM）驗證 CWV 與 INP，取代 lab 數字（目前僅有瀏覽器內單機 Web Vitals 面板，不回傳資料）。

## CI 守門（Lighthouse CI）

GitHub Actions 的 `lighthouse` job（定義於 [.github/workflows/ci.yml](../.github/workflows/ci.yml)）在 `quality` 通過後自動執行，依 [lighthouserc.json](../lighthouserc.json) 對 6 個路由各跑 3 次 Lighthouse（預設 mobile preset，僅執行 `performance` 與 `accessibility` 類別），以中位數（`median-run`）做預算守門。

### 門檻表

| 指標 / 斷言                | 門檻       | 等級    | 聚合方式     | 說明                                                          |
| -------------------------- | ---------- | ------- | ------------ | ------------------------------------------------------------- |
| `largest-contentful-paint` | ≤ 2500 ms  | `error` | `median-run` | LCP 超標直接擋下 CI                                           |
| `cumulative-layout-shift`  | ≤ 0.1      | `error` | `median-run` | CLS 超標直接擋下 CI                                           |
| `categories:accessibility` | ≥ 1（100） | `error` | `median-run` | 2026-12-31 本機 lhci 6 頁 × 3 次共 18 次皆 100 分，維持零退化 |
| `categories:performance`   | ≥ 0.85     | `warn`  | `median-run` | CI runner 共享 CPU 導致 TBT 波動較大，設為警告不誤殺正常變更  |

### 量測路由（共 6 頁，每頁 3 次取中位數）

- **Admin（`http://localhost:3500`）**：`/`、`/orders`、`/products/prod-tee`、`/design-system`
- **Storefront（`http://localhost:3501`）**：`/`、`/products/prod-tee`

> **首次訪客體驗註記**：Lighthouse 每次執行皆使用全新的瀏覽器 context（無既有 `localStorage`），因此站內 Demo 導覽會自動開啟，量測結果反映的是首次訪客進入頁面時的真實體驗。

### 查看報告

- 每次 `lighthouse` job 執行後（不論成功或失敗），會將 `.lighthouseci/` 上傳為 GitHub Actions artifact **`lighthouse-reports`**（保留 14 天）。
- 下載解壓後，直接以瀏覽器開啟 `.lighthouseci/reports/` 中的 HTML 報告即可檢視各頁 3 次量測細節。
- 報告僅保存於 GitHub artifact，**不使用** `temporary-public-storage` 或任何第三方公開儲存空間。

### 本機重現指令

```bash
pnpm build
pnpm --filter @commerceops/admin exec next start -p 3500 &
pnpm --filter @commerceops/storefront exec next start -p 3501 &
pnpm lhci
```

### 實測（2026-12-31，本機 lhci autorun）

量測條件：`@lhci/cli` 0.18.0（內含 Lighthouse 13.9.0）、mobile preset（simulated throttling）、production build、本機 localhost、每頁 3 次。修正前的數字是同一天用 Lighthouse 13.9.1 mobile 量的。localhost lab data，不是 field CWV。

| 路由                            | LCP 修正前            | LCP 修正後（中位數） | CLS 修正前 | CLS 修正後（中位數） | performance 修正後 | accessibility 修正後 |
| ------------------------------- | --------------------- | -------------------- | ---------- | -------------------- | ------------------ | -------------------- |
| admin `/`                       | 2570～2721 ms（3 次） | 754 ms               | 0.0675     | 0.0001               | 1.00               | 1.00                 |
| admin `/orders`                 | 2600 ms               | 754 ms               | 0.0008     | 0.0008               | 1.00               | 1.00                 |
| admin `/products/prod-tee`      | 2878 ms               | 755 ms               | 0.0802     | 0                    | 1.00               | 1.00                 |
| admin `/design-system`          | 754 ms                | 754 ms               | 0          | 0                    | 1.00               | 1.00                 |
| storefront `/`                  | 1714 ms               | 980 ms               | 0          | 0                    | 1.00               | 1.00                 |
| storefront `/products/prod-tee` | 978 ms                | 980 ms               | 0          | 0                    | 1.00               | 1.00                 |

#### 修正原因

- 儀表板、訂單、商品表單三頁的頁首在伺服器端 HTML 裡不是最終節點（儀表板與商品表單在載入中只渲染骨架；訂單頁的頁首在 Suspense fallback 內，hydration 後被整個換掉），頁首描述成為 JS 執行後才出現的新元素，LCP 因此延到約 2.6～2.9 秒。
- 修正：三頁的頁首移到載入分支與 Suspense 之外，伺服器端 HTML 就是最終節點；儀表板的總筆數用固定寬度的 placeholder。
- 骨架尺寸對齊最終內容（KPI 骨架沿用卡片外框；商品表單載入區塊給 min-h），消除 KPI grid 與 footer 的位移。

#### 守門驗證（故意退化）

- 儀表板在資料載入完成後才在 KPI 上方插入 256px 的區塊（模擬晚到的橫幅）：CLS 0.1097，lhci assert 失敗、exit 1，已還原。
- 只拿掉儀表板的載入骨架：CLS 0.0829；拿掉訂單頁的 Suspense fallback：CLS 0.0189。兩者都低於 0.1，所以 CI 不會擋。
- 也就是說，門檻 0.1 只擋「良好」等級以外的退化；目前實測都在 0.001 以下，如果要更早抓到中度位移，可以把門檻調嚴（屬於預算決策，由專案負責人決定，目前維持 0.1）。
