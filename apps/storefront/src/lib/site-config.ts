/**
 * Storefront 公開網址與搜尋引擎索引開關設定（純函式＋常數）。
 * 僅讀取公開的 NEXT_PUBLIC_* 環境變數，不得放入任何 secrets。
 */

export const DEFAULT_STOREFRONT_URL = "http://localhost:3001";
export const DEFAULT_ADMIN_URL = "http://localhost:3000";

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

/** 僅在環境變數嚴格等於 "true" 時允許搜尋引擎索引，其餘一律視為 false。 */
export function parseAllowIndexing(value: string | undefined): boolean {
  return value === "true";
}

export const STOREFRONT_URL = normalizeBaseUrl(
  process.env.NEXT_PUBLIC_STOREFRONT_URL,
  DEFAULT_STOREFRONT_URL,
);

export const ADMIN_URL = normalizeBaseUrl(process.env.NEXT_PUBLIC_ADMIN_URL, DEFAULT_ADMIN_URL);

export const ALLOW_INDEXING = parseAllowIndexing(process.env.NEXT_PUBLIC_ALLOW_INDEXING);
