"use client";

import type { ReactNode } from "react";
import { can, type Permission } from "@/lib/rbac";
import { useAppStore } from "@/store/useAppStore";

/** 元件層權限：沒有權限就不 render（或 render fallback）。 */
export function Can({
  permission,
  fallback = null,
  children,
}: {
  permission: Permission;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const role = useAppStore((s) => s.role);
  return can(role, permission) ? <>{children}</> : <>{fallback}</>;
}
