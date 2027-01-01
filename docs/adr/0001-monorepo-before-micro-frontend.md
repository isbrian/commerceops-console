# ADR-0001：先 Monorepo，微前端等規模到了再評估

狀態：已採用（2026-12-29）

## 背景

產品是從零打造的 SaaS 電商平台，未來會有後台（admin）、店面（storefront）、可能的 WMS 獨立台。團隊小、部署節奏一致，但需要共享 Design System、API 型別與工具設定。

## 決策

採用 Turborepo + pnpm workspace Monorepo：`apps/*` 放可部署應用，`packages/*` 放共享 UI、api-client、config。workspace packages 直接吃 TS source（internal packages pattern + Next `transpilePackages`），不先做 build step，降低開發摩擦；需要發布到 npm 時再改預編譯。

## 為什麼現在不做微前端（Module Federation）

- 微前端解決的是「多團隊獨立部署、獨立發布節奏」的組織問題；目前單一團隊、同一產品，拆分只會增加 runtime 整合、版本協調與除錯成本。
- 共享 UI 與型別在 Monorepo 內是編譯期保證；微前端共享依賴（React 版本等）是 runtime 協商，失敗模式更難查。
- 觸發重新評估的條件：出現第二個獨立發布節奏的前端團隊、或某模組需要獨立部署/回滾、或建置時間成為瓶頸且 Turborepo 快取無法解決。屆時優先拆邊界最清楚的模組（例如 WMS 揀貨台），而非全站拆分。

## 代價

Monorepo 需要紀律：packages 不得反向依賴 apps；共用設定集中在 `packages/config`；CI 用 Turborepo 快取避免全量重跑。
