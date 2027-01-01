/**
 * Admin 連往前台的公開網址設定（無外部 import，避免拉高 AppShell First Load JS）。
 * 後台一律禁止索引（noindex / disallow），不讀取 NEXT_PUBLIC_ALLOW_INDEXING。
 */

export const DEFAULT_STOREFRONT_URL = "http://localhost:3001";

/** 正規化基準網址：未設定或空白時退回 fallback，驗證為 http(s) 完整網址（不含帳密），並移除結尾多餘斜線。 */
export function normalizeBaseUrl(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  const raw = trimmed ? trimmed : fallback;
  const safeRaw = raw.replace(/^([a-z][a-z\d+.-]*:\/\/)?[^/?#@]*@/i, "$1***@");
  // ponytail: stdlib: new URL() | upgrade if: 需驗證網域白名單、阻擋私網 IP 或自訂路徑規範再抽獨立驗證模組
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`無效的基準網址「${safeRaw}」：必須是 http:// 或 https:// 開頭的完整網址`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`無效的基準網址「${safeRaw}」：必須是 http:// 或 https:// 開頭的完整網址`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(
      `無效的基準網址「${safeRaw}」：不可包含帳號或密碼，必須是 http:// 或 https:// 開頭的完整網址`,
    );
  }
  return raw.replace(/\/+$/, "");
}

export const STOREFRONT_URL = normalizeBaseUrl(
  process.env.NEXT_PUBLIC_STOREFRONT_URL,
  DEFAULT_STOREFRONT_URL,
);
