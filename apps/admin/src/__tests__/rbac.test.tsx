import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Can } from "@/components/Can";
import {
  can,
  maskMoney,
  maskPhone,
  permissionForPath,
  ROLE_HOME,
  ROLE_LABEL,
  type Role,
} from "@/lib/rbac";
import { useAppStore } from "@/store/useAppStore";

describe("RBAC 權限矩陣", () => {
  it("營運可看儀表板、鎖庫存、看金額", () => {
    expect(can("ops", "dashboard:view")).toBe(true);
    expect(can("ops", "orders:lock")).toBe(true);
    expect(can("ops", "finance:view")).toBe(true);
  });

  it("倉管不能看儀表板與金額，但能操作揀貨", () => {
    expect(can("warehouse", "dashboard:view")).toBe(false);
    expect(can("warehouse", "finance:view")).toBe(false);
    expect(can("warehouse", "picking:operate")).toBe(true);
  });

  it("唯讀只能看，不能鎖庫存或操作揀貨", () => {
    expect(can("readonly", "orders:view")).toBe(true);
    expect(can("readonly", "orders:lock")).toBe(false);
    expect(can("readonly", "picking:operate")).toBe(false);
  });

  it("商品權限：營運可編輯、唯讀只能看、倉管完全無入口", () => {
    expect(can("ops", "products:view")).toBe(true);
    expect(can("ops", "products:edit")).toBe(true);
    expect(can("readonly", "products:view")).toBe(true);
    expect(can("readonly", "products:edit")).toBe(false);
    expect(can("warehouse", "products:view")).toBe(false);
    expect(can("warehouse", "products:edit")).toBe(false);
  });
  it("每個角色的 ROLE_HOME 都必須通過該路徑權限檢查", () => {
    for (const role of Object.keys(ROLE_LABEL) as Role[]) {
      const home = ROLE_HOME[role];
      const needed = permissionForPath(home);
      expect(needed).toBeDefined();
      expect(can(role, needed!)).toBe(true);
    }
  });
});

describe("欄位遮罩", () => {
  it("唯讀角色金額與電話被遮罩，營運完整顯示", () => {
    expect(maskMoney("readonly", 12345)).toBe("NT$ ••••");
    expect(maskMoney("ops", 12345)).toContain("12,345");
    expect(maskPhone("readonly", "0912345678")).toBe("0912•••678");
    expect(maskPhone("ops", "0912345678")).toBe("0912345678");
    expect(maskPhone("readonly", "09XX-123-456")).toBe("09XX•••456");
    expect(maskPhone("ops", "09XX-123-456")).toBe("09XX-123-456");
  });
});

describe("<Can> 元件層權限", () => {
  it("唯讀角色不 render 鎖定按鈕，顯示 fallback", () => {
    useAppStore.setState({ role: "readonly" });
    render(
      <Can permission="orders:lock" fallback={<p>無權限</p>}>
        <button>鎖定庫存</button>
      </Can>,
    );
    expect(screen.queryByRole("button", { name: "鎖定庫存" })).toBeNull();
    expect(screen.getByText("無權限")).toBeInTheDocument();
  });

  it("營運角色 render 鎖定按鈕", () => {
    useAppStore.setState({ role: "ops" });
    render(
      <Can permission="orders:lock" fallback={<p>無權限</p>}>
        <button>鎖定庫存</button>
      </Can>,
    );
    expect(screen.getByRole("button", { name: "鎖定庫存" })).toBeInTheDocument();
  });
});
