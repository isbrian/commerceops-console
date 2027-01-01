"use client";

import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Skeleton,
  contrastRatio,
  formatContrastRatio,
  tokens,
  wcagLevel,
  type BadgeTone,
  type ButtonSize,
  type ButtonVariant,
  type SemanticColorKey,
  type WcagLevel,
} from "@commerceops/ui";
import { useAppStore } from "@/store/useAppStore";

interface ColorSwatchSpec {
  key: SemanticColorKey;
  label: string;
  utility: string;
  usage: string;
}

const COLOR_SWATCHES: ColorSwatchSpec[] = [
  { key: "brand", label: "Brand 品牌深色", utility: "bg-brand", usage: "品牌識別底色與前台標誌" },
  {
    key: "sidebar",
    label: "Sidebar 側欄底色",
    utility: "bg-sidebar",
    usage: "後台深色導覽側欄背景",
  },
  {
    key: "sidebarMuted",
    label: "Sidebar Muted",
    utility: "text-sidebar-muted",
    usage: "深色側欄次要字與圖表座標軸",
  },
  {
    key: "accent",
    label: "Accent 主互動色",
    utility: "bg-accent",
    usage: "主按鈕、啟用導覽與重點操作（teal-700）",
  },
  {
    key: "accentHover",
    label: "Accent Hover",
    utility: "hover:bg-accent-hover",
    usage: "主互動按鈕滑過狀態（teal-800）",
  },
  {
    key: "chart",
    label: "Chart 圖表主色",
    utility: "tokens.color.chart",
    usage: "銷售趨勢圖 SVG 折線與面積填色",
  },
  {
    key: "surface",
    label: "Surface 表面底色",
    utility: "bg-surface",
    usage: "卡片、表單控制項與頂欄底色",
  },
  {
    key: "background",
    label: "Background 頁面底色",
    utility: "bg-background",
    usage: "全站頁面背景（slate-50）",
  },
  {
    key: "border",
    label: "Border 邊框線",
    utility: "border-border",
    usage: "卡片外框與表頭分隔線",
  },
  {
    key: "text",
    label: "Text 主文字",
    utility: "text-foreground",
    usage: "主要標題與內文（slate-900）",
  },
  {
    key: "textMuted",
    label: "Text Muted 次要文字",
    utility: "text-muted",
    usage: "淺底說明文字與表頭（slate-500，≥ 4.5:1）",
  },
];

const BUTTON_VARIANTS: Array<{ variant: ButtonVariant; label: string }> = [
  { variant: "primary", label: "Primary" },
  { variant: "secondary", label: "Secondary" },
  { variant: "ghost", label: "Ghost" },
  { variant: "danger", label: "Danger" },
];

const BUTTON_SIZES: Array<{ size: ButtonSize; label: string }> = [
  { size: "sm", label: "Small（sm）" },
  { size: "md", label: "Medium（md）" },
];

const TYPE_SCALE = [
  {
    name: "頁面主標題",
    className: "text-2xl font-bold text-foreground",
    spec: "24px / 700",
    sample: "CommerceOps 營運中台",
  },
  {
    name: "區塊標題",
    className: "text-lg font-semibold text-foreground",
    spec: "18px / 600",
    sample: "近 14 天營收趨勢",
  },
  {
    name: "卡片標題與正文",
    className: "text-sm font-medium leading-[1.75] text-foreground",
    spec: "14px / 500 / 行高 1.75",
    sample: "所有訂單、金額與即時推播皆為合成 mock 資料。",
  },
  {
    name: "次要說明",
    className: "text-[13px] font-normal leading-[1.75] text-muted",
    spec: "13px / 400 / 行高 1.75",
    sample: "淺底小字至少使用 slate-500 以維持 AA 對比度。",
  },
  {
    name: "標籤與徽章",
    className: "text-xs font-medium text-slate-700",
    spec: "12px / 500",
    sample: "展示專案・字重不低於 400",
  },
] as const;

const SPACING_SCALE = [
  { token: "p-2 / gap-2", px: "8px", widthClass: "w-2" },
  { token: "p-3 / gap-3", px: "12px", widthClass: "w-3" },
  { token: "p-4 / gap-4", px: "16px", widthClass: "w-4" },
  { token: "p-5 / gap-5", px: "20px", widthClass: "w-5" },
  { token: "p-6 / gap-6", px: "24px", widthClass: "w-6" },
] as const;

function levelBadgeTone(level: WcagLevel): BadgeTone {
  if (level === "AAA" || level === "AA") return "emerald";
  if (level === "AA Large") return "amber";
  return "rose";
}

export default function DesignSystemPage() {
  const pushToast = useAppStore((s) => s.pushToast);
  const [sampleInput, setSampleInput] = useState("SKU-TEE-M-BLK");
  const [sampleSelect, setSampleSelect] = useState("paid");

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold text-foreground">Design System 展示頁</h1>
          <Badge tone="emerald">@commerceops/ui</Badge>
        </div>
        <p className="max-w-3xl text-sm leading-[1.75] text-muted">
          本頁展示 Monorepo 共用元件庫與語意 Design Tokens（單一來源{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
            packages/ui/src/tokens.ts
          </code>
          ）。所有色票對比度皆由 WCAG 2.1 相對亮度純函式即時計算，未引入外部 Storybook 或額外套件。
        </p>
      </header>

      {/* 1. 色彩 Tokens 與 WCAG 對比度 */}
      <Card title="色彩 Tokens 與 WCAG 2.1 對比度">
        <p className="mb-4 text-sm leading-[1.75] text-muted">
          每個語意色票同時計算對白底（
          <code className="text-xs text-slate-700">{tokens.color.surface}</code>
          ）與對深色側欄底（<code className="text-xs text-slate-700">{tokens.color.sidebar}</code>
          ）的對比度。WCAG 2.1 AA 標準為一般文字 ≥ 4.5:1、大字 ≥ 3.0:1、AAA ≥ 7.0:1。
        </p>
        <div
          data-testid="ds-colors"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {COLOR_SWATCHES.map((swatch) => {
            const hex = tokens.color[swatch.key];
            const vsWhite = contrastRatio(hex, tokens.color.surface);
            const vsDark = contrastRatio(hex, tokens.color.sidebar);
            const whiteLevel = wcagLevel(vsWhite);
            const darkLevel = wcagLevel(vsDark);

            return (
              <div
                key={swatch.key}
                className="flex min-w-0 flex-col justify-between rounded-xl border border-border bg-surface p-3.5"
              >
                <div className="space-y-2.5">
                  <div
                    className="h-12 w-full rounded-lg border border-border"
                    style={{ backgroundColor: hex }}
                    aria-hidden
                  />
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">{swatch.label}</h3>
                    <code className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                      {hex}
                    </code>
                  </div>
                  <p className="text-xs leading-[1.7] text-muted">{swatch.usage}</p>
                  <p className="text-xs text-slate-600">
                    Token：<code className="font-mono">{swatch.utility}</code>
                  </p>
                </div>

                <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-600">對白底</dt>
                    <dd className="flex items-center gap-1.5 font-medium text-foreground">
                      <span>{formatContrastRatio(vsWhite)}</span>
                      <Badge tone={levelBadgeTone(whiteLevel)}>{whiteLevel}</Badge>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-600">對深底</dt>
                    <dd className="flex items-center gap-1.5 font-medium text-foreground">
                      <span>{formatContrastRatio(vsDark)}</span>
                      <Badge tone={levelBadgeTone(darkLevel)}>{darkLevel}</Badge>
                    </dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>
      </Card>

      {/* 2. 字級、間距與圓角 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="字級與系統字體堆疊（Typography）">
          <p className="mb-4 text-sm leading-[1.75] text-muted">
            採用系統字體堆疊避免 Webfont 下載造成 CLS；14px 以下中文字重不低於 400，說明文字行高維持
            1.7–1.8。
          </p>
          <div className="mb-4 rounded-lg border border-border bg-background p-3">
            <p className="text-xs font-medium text-slate-600">
              font-sans（由 tailwind-preset 注入）
            </p>
            <p className="mt-1 break-words font-mono text-xs leading-[1.7] text-slate-700">
              {tokens.fontFamily.sans.join(", ")}
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {TYPE_SCALE.map((item) => (
              <div key={item.name} className="space-y-1 py-2.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span className="font-medium text-slate-700">{item.name}</span>
                  <code className="font-mono">{item.spec}</code>
                </div>
                <p className={item.className}>{item.sample}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card title="間距與圓角（Spacing & Radius）">
          <p className="mb-4 text-sm leading-[1.75] text-muted">
            間距以 4px 基準遞增，圓角統一收斂為控制項 8px（
            <code className="text-xs">rounded-lg</code>
            ）與卡片 12px（<code className="text-xs">rounded-xl</code>）。
          </p>
          <div className="space-y-5">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">常用間距</h3>
              <div className="space-y-2">
                {SPACING_SCALE.map((s) => (
                  <div key={s.token} className="flex items-center gap-3 text-xs">
                    <code className="w-28 shrink-0 font-mono text-slate-700">{s.token}</code>
                    <div className="flex flex-1 items-center gap-2">
                      <span className={`h-3 rounded bg-accent ${s.widthClass}`} aria-hidden />
                      <span className="text-muted">{s.px}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">圓角規格</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-background p-3">
                  <div
                    className="h-10 w-16 rounded-lg border-2 border-accent bg-surface"
                    aria-hidden
                  />
                  <span className="text-xs font-medium text-foreground">Control</span>
                  <code className="text-xs text-muted">{tokens.radius.control} / rounded-lg</code>
                </div>
                <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-background p-3">
                  <div
                    className="h-10 w-16 rounded-xl border-2 border-accent bg-surface"
                    aria-hidden
                  />
                  <span className="text-xs font-medium text-foreground">Card</span>
                  <code className="text-xs text-muted">{tokens.radius.card} / rounded-xl</code>
                </div>
                <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-background p-3">
                  <div
                    className="h-10 w-16 rounded-full border-2 border-accent bg-surface"
                    aria-hidden
                  />
                  <span className="text-xs font-medium text-foreground">Badge</span>
                  <code className="text-xs text-muted">9999px / rounded-full</code>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* 3. Button */}
      <Card title="Button 按鈕">
        <p className="mb-4 text-sm leading-[1.75] text-muted">
          提供 4 種語意樣式與 2 種尺寸。主按鈕採用{" "}
          <code className="text-xs text-slate-700">bg-accent</code>（teal-700）確保白字對比度達
          AA；鍵盤操作時顯示 <code className="text-xs text-slate-700">focus-visible</code> 外框。
        </p>
        <div className="space-y-5">
          {BUTTON_SIZES.map(({ size, label }) => (
            <div key={size} className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</h3>
              <div className="flex flex-wrap items-center gap-2.5">
                {BUTTON_VARIANTS.map(({ variant, label: vLabel }) => (
                  <Button key={`${size}-${variant}`} variant={variant} size={size} type="button">
                    {vLabel}
                  </Button>
                ))}
              </div>
            </div>
          ))}

          <div className="space-y-2 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Disabled 停用狀態
            </h3>
            <div className="flex flex-wrap items-center gap-2.5">
              {BUTTON_VARIANTS.map(({ variant, label: vLabel }) => (
                <Button key={`disabled-${variant}`} variant={variant} type="button" disabled>
                  {vLabel}（停用）
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Focus 鍵盤焦點狀態
            </h3>
            <p className="text-xs leading-[1.7] text-muted">
              按 Tab 鍵可依序聚焦各按鈕；下方同時展示聚焦外框（ring-2 ring-offset-1）視覺樣式。
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                variant="primary"
                type="button"
                className="outline-none ring-2 ring-teal-500 ring-offset-1"
              >
                Primary Focus 預覽
              </Button>
              <Button
                variant="secondary"
                type="button"
                className="outline-none ring-2 ring-slate-400 ring-offset-1"
              >
                Secondary Focus 預覽
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* 4. Badge 與訂單狀態色票 */}
      <Card title="Badge 徽章與訂單狀態對照">
        <p className="mb-4 text-sm leading-[1.75] text-muted">
          全站訂單狀態色票固定對應：待付款（amber）、已付款（blue）、揀貨中（violet）、已出貨（emerald）、已取消（slate），並提供
          rose 供警示或錯誤使用。各頁面不得自行發明其他狀態色票。
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(tokens.status).map(([key, item]) => {
            const ratioOnBg = contrastRatio(item.hex, item.bg);
            const level = wcagLevel(ratioOnBg);
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3.5 py-3"
              >
                <div className="space-y-1">
                  <Badge tone={item.tone}>{item.label}</Badge>
                  <p className="text-xs text-muted">
                    tone：<code className="font-mono text-slate-700">{item.tone}</code>（{key}）
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-medium text-foreground">{formatContrastRatio(ratioOnBg)}</p>
                  <p className="text-muted">對徽章底 {level}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* 5. Card */}
      <Card title="Card 卡片容器">
        <p className="mb-4 text-sm leading-[1.75] text-muted">
          用於聚合區塊資料，統一使用 <code className="text-xs text-slate-700">border-border</code>{" "}
          與 <code className="text-xs text-slate-700">bg-surface</code>
          ，支援可選的標題列與右側操作區。
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card
            title="含標題與操作區"
            action={
              <Button size="sm" variant="secondary" type="button">
                匯出報表
              </Button>
            }
          >
            <p className="text-sm leading-[1.75] text-slate-600">
              標準後台卡片配置，適合儀表板圖表、訂單列表或商品表單區塊。
            </p>
          </Card>
          <Card>
            <p className="text-sm font-medium text-foreground">無標題列卡片</p>
            <p className="mt-1 text-sm leading-[1.75] text-muted">
              省略 <code className="text-xs text-slate-700">title</code>{" "}
              屬性時僅保留圓角容器與內距，適合 KPI 數值摘要卡。
            </p>
          </Card>
        </div>
      </Card>

      {/* 6. Input & Select */}
      <Card title="Input 與 Select 表單控制項">
        <p className="mb-4 text-sm leading-[1.75] text-muted">
          表單欄位固定高度 36px（<code className="text-xs text-slate-700">h-9</code>
          ），所有控制項皆須搭配明確 <code className="text-xs text-slate-700">
            &lt;label&gt;
          </code>{" "}
          與錯誤提示關聯（<code className="text-xs text-slate-700">aria-invalid</code> /{" "}
          <code className="text-xs text-slate-700">aria-describedby</code>）。
        </p>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* 一般狀態 */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">一般狀態</h3>
            <div className="space-y-1.5">
              <label htmlFor="ds-input-normal" className="block text-sm font-medium text-slate-700">
                商品 SKU 編號
              </label>
              <Input
                id="ds-input-normal"
                value={sampleInput}
                onChange={(e) => setSampleInput(e.target.value)}
                placeholder="例如 SKU-TEE-M-BLK"
                className="w-full"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="ds-select-normal"
                className="block text-sm font-medium text-slate-700"
              >
                訂單狀態篩選
              </label>
              <Select
                id="ds-select-normal"
                value={sampleSelect}
                onChange={(e) => setSampleSelect(e.target.value)}
                className="w-full"
              >
                <option value="pending">待付款</option>
                <option value="paid">已付款</option>
                <option value="picking">揀貨中</option>
                <option value="shipped">已出貨</option>
              </Select>
            </div>
          </div>

          {/* 錯誤狀態 */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">錯誤狀態</h3>
            <div className="space-y-1.5">
              <label htmlFor="ds-input-error" className="block text-sm font-medium text-slate-700">
                商品售價（必填）
              </label>
              <Input
                id="ds-input-error"
                defaultValue="-100"
                aria-invalid="true"
                aria-describedby="ds-input-error-msg"
                className="w-full border-rose-500 focus:border-rose-600 focus:ring-rose-500/30"
              />
              <p id="ds-input-error-msg" className="text-xs font-medium text-rose-700">
                售價必須大於 0 元。
              </p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="ds-select-error" className="block text-sm font-medium text-slate-700">
                出貨倉庫
              </label>
              <Select
                id="ds-select-error"
                defaultValue=""
                aria-invalid="true"
                aria-describedby="ds-select-error-msg"
                className="w-full border-rose-500 focus:border-rose-600 focus:ring-rose-500/30"
              >
                <option value="">請選擇倉庫</option>
                <option value="tpe">台北一倉</option>
                <option value="txg">台中二倉</option>
              </Select>
              <p id="ds-select-error-msg" className="text-xs font-medium text-rose-700">
                請指定出貨倉庫再送出。
              </p>
            </div>
          </div>

          {/* 停用狀態 */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">停用狀態</h3>
            <div className="space-y-1.5">
              <label
                htmlFor="ds-input-disabled"
                className="block text-sm font-medium text-slate-700"
              >
                系統單號（唯讀）
              </label>
              <Input
                id="ds-input-disabled"
                defaultValue="ORD-2026-0001"
                disabled
                className="w-full cursor-not-allowed bg-slate-100 text-slate-500"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="ds-select-disabled"
                className="block text-sm font-medium text-slate-700"
              >
                計價幣別（鎖定）
              </label>
              <Select
                id="ds-select-disabled"
                defaultValue="TWD"
                disabled
                className="w-full cursor-not-allowed bg-slate-100 text-slate-500"
              >
                <option value="TWD">新台幣（TWD）</option>
              </Select>
            </div>
          </div>
        </div>
      </Card>

      {/* 7. Toast */}
      <Card title="Toast 即時通知">
        <p className="mb-4 text-sm leading-[1.75] text-muted">
          透過既有 Zustand store 的 <code className="text-xs text-slate-700">pushToast</code>{" "}
          觸發，由 <code className="text-xs text-slate-700">AppShell</code> 中的{" "}
          <code className="text-xs text-slate-700">ToastViewport</code> 統一呈現並於 4.5
          秒後自動關閉。
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="primary"
            onClick={() =>
              pushToast({
                tone: "success",
                title: "操作成功（示範）",
                description: "已透過共用 ToastViewport 送出成功通知。",
              })
            }
          >
            觸發 Success Toast
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() =>
              pushToast({
                tone: "error",
                title: "操作失敗（示範）",
                description: "樂觀更新已回滾，請稍後重試。",
              })
            }
          >
            觸發 Error Toast
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              pushToast({
                tone: "info",
                title: "系統訊息（示範）",
                description: "收到一筆新的即時推播事件。",
              })
            }
          >
            觸發 Info Toast
          </Button>
        </div>
      </Card>

      {/* 8. Skeleton & EmptyState */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Skeleton 載入骨架">
          <p className="mb-4 text-sm leading-[1.75] text-muted">
            用於非同步載入與 Suspense fallback，預留與最終版面同高的區塊以降低 CLS，並支援{" "}
            <code className="text-xs text-slate-700">prefers-reduced-motion</code>。
          </p>
          <div className="space-y-3 rounded-lg border border-border bg-background p-4">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <div className="flex gap-2 pt-1">
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-8 w-20" />
            </div>
          </div>
        </Card>

        <Card title="EmptyState 空狀態">
          <p className="mb-4 text-sm leading-[1.75] text-muted">
            用於搜尋或篩選結果為零時提供清楚回饋，避免呈現空白區塊。
          </p>
          <div className="rounded-lg border border-border bg-background">
            <EmptyState
              title="目前沒有符合條件的資料"
              description="請調整篩選條件或清除關鍵字後再試一次。"
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
