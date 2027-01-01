import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  formatContrastRatio,
  parseHexColor,
  relativeLuminance,
  tokens,
  wcagLevel,
} from "@commerceops/ui";
import { permissionForPath } from "@/lib/rbac";

describe("WCAG 2.1 對比度純函式", () => {
  it("#000000 對 #ffffff 為 21:1（支援 3 碼與 6 碼）", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 5);
  });

  it("同色 #ffffff 對 #ffffff 為 1:1", () => {
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("#fff", "#fff")).toBeCloseTo(1, 5);
  });

  it("順序對稱：contrastRatio(a, b) === contrastRatio(b, a)", () => {
    expect(contrastRatio(tokens.color.accent, tokens.color.surface)).toBeCloseTo(
      contrastRatio(tokens.color.surface, tokens.color.accent),
      10,
    );
  });

  it("設計底線：teal-700（accent）對白底 ≥ 4.5:1", () => {
    const ratio = contrastRatio(tokens.color.accent, tokens.color.surface);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    expect(wcagLevel(ratio)).toBe("AA");
  });

  it("設計底線：slate-500（textMuted）對頁面底色 #f8fafc ≥ 4.5:1", () => {
    const ratio = contrastRatio(tokens.color.textMuted, tokens.color.background);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    expect(wcagLevel(ratio)).toBe("AA");
  });

  it("設計底線：深色側欄輔助字（sidebarMuted）對側欄底色 ≥ 4.5:1", () => {
    const ratio = contrastRatio(tokens.color.sidebarMuted, tokens.color.sidebar);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("wcagLevel 分級與 formatContrastRatio 格式正確", () => {
    expect(wcagLevel(7)).toBe("AAA");
    expect(wcagLevel(4.5)).toBe("AA");
    expect(wcagLevel(3)).toBe("AA Large");
    expect(wcagLevel(2.99)).toBe("Fail");
    expect(formatContrastRatio(21)).toBe("21.00:1");
    expect(formatContrastRatio(1)).toBe("1.00:1");
  });

  it("parseHexColor / relativeLuminance 邊界與無效輸入驗證", () => {
    expect(parseHexColor("#0f766e")).toEqual([15, 118, 110]);
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#ffffff")).toBe(1);
    expect(() => parseHexColor("not-a-color")).toThrow(/Invalid hex color/);
  });

  it("/design-system 不受 RBAC 路由權限擋截（permissionForPath 為 undefined）", () => {
    expect(permissionForPath("/design-system")).toBeUndefined();
  });
});
