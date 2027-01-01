import { tokens } from "./src/tokens";

/**
 * 共用 Tailwind CSS preset（保留 Tailwind 預設調色盤，以 theme.extend 掛入語意 tokens 與字型）。
 */
const uiPreset = {
  theme: {
    extend: {
      colors: {
        brand: tokens.color.brand,
        sidebar: tokens.color.sidebar,
        "sidebar-muted": tokens.color.sidebarMuted,
        accent: {
          DEFAULT: tokens.color.accent,
          hover: tokens.color.accentHover,
        },
        surface: tokens.color.surface,
        background: tokens.color.background,
        border: tokens.color.border,
        foreground: tokens.color.text,
        muted: tokens.color.textMuted,
      },
      fontFamily: {
        sans: [...tokens.fontFamily.sans],
      },
    },
  },
};

export default uiPreset;
