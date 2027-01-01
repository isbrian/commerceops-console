import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STOREFRONT_URL, normalizeBaseUrl, parseAllowIndexing } from "@/lib/site-config";

describe("storefront site-config", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  describe("normalizeBaseUrl", () => {
    it("未設定、空字串或純空白時回傳預設值", () => {
      expect(normalizeBaseUrl(undefined, DEFAULT_STOREFRONT_URL)).toBe("http://localhost:3001");
      expect(normalizeBaseUrl("", DEFAULT_STOREFRONT_URL)).toBe("http://localhost:3001");
      expect(normalizeBaseUrl("   ", DEFAULT_STOREFRONT_URL)).toBe("http://localhost:3001");
    });

    it("移除前後空白與結尾單一／多個斜線，並保留合法 http／https 與路徑前綴", () => {
      expect(normalizeBaseUrl("https://shop.example.com/", DEFAULT_STOREFRONT_URL)).toBe(
        "https://shop.example.com",
      );
      expect(normalizeBaseUrl("https://shop.example.com///", DEFAULT_STOREFRONT_URL)).toBe(
        "https://shop.example.com",
      );
      expect(normalizeBaseUrl("  https://shop.example.com///  ", DEFAULT_STOREFRONT_URL)).toBe(
        "https://shop.example.com",
      );
      expect(normalizeBaseUrl("http://localhost:3001/", DEFAULT_STOREFRONT_URL)).toBe(
        "http://localhost:3001",
      );
      expect(normalizeBaseUrl("https://shop.example.com/store/", DEFAULT_STOREFRONT_URL)).toBe(
        "https://shop.example.com/store",
      );
      expect(normalizeBaseUrl("https://shop.example.com", DEFAULT_STOREFRONT_URL)).toBe(
        "https://shop.example.com",
      );
    });

    it.each([
      ["無協定", "shop.example.com"],
      ["無協定含埠號（localhost: 會被誤判為協定）", "localhost:3001"],
      ["非 http(s) 協定（ftp）", "ftp://shop.example.com"],
      ["非 http(s) 協定（javascript）", "javascript:alert(1)"],
      ["空主機", "https://"],
    ])("拒絕不合法網址：%s（%s）", (_label, invalidUrl) => {
      expect(() => normalizeBaseUrl(invalidUrl, DEFAULT_STOREFRONT_URL)).toThrow(invalidUrl);
      expect(() => normalizeBaseUrl(invalidUrl, DEFAULT_STOREFRONT_URL)).toThrow(
        /http:\/\/|https:\/\//,
      );
    });

    it.each([
      ["含 scheme 的帳密", "https://user:secret@shop.example.com", "https://***@shop.example.com"],
      ["無 scheme 的帳密", "user:secret@shop.example.com", "***@shop.example.com"],
      ["僅含帳號", "https://secret@shop.example.com", "https://***@shop.example.com"],
    ])("拒絕含帳密網址並遮蔽憑證：%s", (_label, invalidUrl, masked) => {
      let caught: Error | undefined;
      try {
        normalizeBaseUrl(invalidUrl, DEFAULT_STOREFRONT_URL);
      } catch (err) {
        caught = err as Error;
      }
      expect(caught).toBeInstanceOf(Error);
      expect(caught!.message).toContain(masked);
      expect(caught!.message).not.toContain("secret");
      expect(caught!.message).toMatch(/http:\/\/|https:\/\//);
    });
  });

  describe("parseAllowIndexing", () => {
    it("僅在嚴格等於 'true' 時回傳 true，其餘皆為 false", () => {
      expect(parseAllowIndexing("true")).toBe(true);
      expect(parseAllowIndexing(undefined)).toBe(false);
      expect(parseAllowIndexing("")).toBe(false);
      expect(parseAllowIndexing("TRUE")).toBe(false);
      expect(parseAllowIndexing("1")).toBe(false);
      expect(parseAllowIndexing("false")).toBe(false);
      expect(parseAllowIndexing(" true ")).toBe(false);
    });
  });

  describe("robots()", () => {
    it("ALLOW_INDEXING 未設定或非 'true' 時回傳 disallow 並保留 sitemap", async () => {
      vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "");
      vi.stubEnv("NEXT_PUBLIC_STOREFRONT_URL", "https://shop.example.com/");
      vi.resetModules();

      const { default: robots } = await import("@/app/robots");
      expect(robots()).toEqual({
        rules: { userAgent: "*", disallow: "/" },
        sitemap: "https://shop.example.com/sitemap.xml",
      });
    });

    it("ALLOW_INDEXING 為 'true' 時回傳 allow 並保留 sitemap", async () => {
      vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "true");
      vi.stubEnv("NEXT_PUBLIC_STOREFRONT_URL", "https://shop.example.com///");
      vi.resetModules();

      const { default: robots } = await import("@/app/robots");
      expect(robots()).toEqual({
        rules: { userAgent: "*", allow: "/" },
        sitemap: "https://shop.example.com/sitemap.xml",
      });
    });
  });
});
