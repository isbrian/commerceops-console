/**
 * @commerceops/ui — Design System Tokens（單一來源）
 *
 * 所有語意色值皆對應 Tailwind 3.4 調色盤實際色碼，同時供 Tailwind preset
 * 與 JS/SVG（如 SalesChart、WCAG 對比度計算）共用，避免 TS 與 CSS 各自維護兩份數值。
 * 狀態色票全站一致：待付款=amber、已付款=blue、揀貨中=violet、已出貨=emerald、已取消=slate。
 */
export const tokens = {
  color: {
    brand: "#0f172a",
    sidebar: "#0f172a",
    sidebarMuted: "#94a3b8",
    accent: "#0f766e",
    accentHover: "#115e59",
    chart: "#0d9488",
    surface: "#ffffff",
    background: "#f8fafc",
    border: "#e2e8f0",
    text: "#0f172a",
    textMuted: "#64748b",
  },
  status: {
    pending: { tone: "amber", label: "待付款", hex: "#b45309", bg: "#fffbeb" },
    paid: { tone: "blue", label: "已付款", hex: "#1d4ed8", bg: "#eff6ff" },
    picking: { tone: "violet", label: "揀貨中", hex: "#6d28d9", bg: "#f5f3ff" },
    shipped: { tone: "emerald", label: "已出貨", hex: "#047857", bg: "#ecfdf5" },
    cancelled: { tone: "slate", label: "已取消", hex: "#475569", bg: "#f1f5f9" },
    danger: { tone: "rose", label: "警示／錯誤", hex: "#be123c", bg: "#fff1f2" },
  },
  fontFamily: {
    sans: [
      "-apple-system",
      "BlinkMacSystemFont",
      "'Segoe UI'",
      "'Noto Sans TC'",
      "'PingFang TC'",
      "'Microsoft JhengHei'",
      "sans-serif",
    ],
  },
  radius: {
    card: "0.75rem",
    control: "0.5rem",
  },
} as const;

export type SemanticColorKey = keyof typeof tokens.color;
export type StatusTokenKey = keyof typeof tokens.status;
