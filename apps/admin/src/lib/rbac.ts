/**
 * RBAC 權限模型（mock：真實環境權限應由後端 token claims 下發，前端只做呈現層控管，
 * 後端 API 仍須逐一驗權限，不能只靠前端隱藏按鈕）。
 */
export type Role = "ops" | "warehouse" | "readonly";

export const ROLE_LABEL: Record<Role, string> = {
  ops: "營運",
  warehouse: "倉管",
  readonly: "唯讀",
};

export type Permission =
  | "dashboard:view"
  | "orders:view"
  | "orders:lock"
  | "products:view"
  | "products:edit"
  | "picking:view"
  | "picking:operate"
  | "finance:view";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  ops: [
    "dashboard:view",
    "orders:view",
    "orders:lock",
    "products:view",
    "products:edit",
    "picking:view",
    "picking:operate",
    "finance:view",
  ],
  // 倉管不碰商品主檔：無 products:view，側欄入口消失、直接打網址也會被守衛導走
  warehouse: ["orders:view", "picking:view", "picking:operate"],
  // 唯讀可看商品與表單，但無 products:edit：欄位與按鈕停用
  readonly: ["dashboard:view", "orders:view", "products:view", "picking:view"],
};

/** 各角色無權限存取當前頁面時的預設導向路由（與權限矩陣並列，避免在元件寫死角色條件判斷）。 */
export const ROLE_HOME: Record<Role, string> = {
  ops: "/orders",
  warehouse: "/picking",
  readonly: "/orders",
};

/** 路由守衛對照：子路徑（如 /products/[id]、/products/new）繼承父層權限。 */
export function permissionForPath(pathname: string): Permission | undefined {
  if (pathname === "/") return "dashboard:view";
  if (pathname.startsWith("/orders")) return "orders:view";
  if (pathname.startsWith("/products")) return "products:view";
  if (pathname.startsWith("/picking")) return "picking:view";
  return undefined;
}

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** 欄位層遮罩：無 finance:view 權限時金額與電話不完整顯示。 */
export function maskMoney(role: Role, amount: number): string {
  if (can(role, "finance:view")) return `NT$ ${amount.toLocaleString("zh-TW")}`;
  return "NT$ ••••";
}

export function maskPhone(role: Role, phone: string): string {
  if (can(role, "finance:view")) return phone;
  return `${phone.slice(0, 4)}•••${phone.slice(-3)}`;
}
