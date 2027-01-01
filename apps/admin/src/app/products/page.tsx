"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Badge,
  buttonClassName,
  EmptyState,
  Input,
  Skeleton,
  tableHeaderClass,
  tableRowClass,
} from "@commerceops/ui";
import { PRODUCT_STATUS_LABEL, type Product } from "@commerceops/api-client";
import { Can } from "@/components/Can";
import { formatDateTime, useProducts } from "@/lib/queries";
import { can, maskMoney } from "@/lib/rbac";
import { summarizeMatrix } from "@/lib/sku-matrix";
import { useAppStore } from "@/store/useAppStore";

const COLUMNS = "lg:grid-cols-[1.6fr_90px_80px_70px_150px_90px_90px_70px]";

function priceRangeLabel(product: Product, role: Parameters<typeof maskMoney>[0]): string {
  const { priceRange } = summarizeMatrix(product.skus);
  if (!priceRange) return "—";
  if (!can(role, "finance:view")) return "NT$ ••••";
  return priceRange.min === priceRange.max
    ? maskMoney(role, priceRange.min)
    : `${maskMoney(role, priceRange.min)} – ${priceRange.max.toLocaleString("zh-TW")}`;
}

export default function ProductsPage() {
  const role = useAppStore((s) => s.role);
  const { data: products, isLoading } = useProducts();
  const [keyword, setKeyword] = useState("");

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!products) return [];
    if (!kw) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(kw) ||
        p.category.includes(kw) ||
        p.brand.toLowerCase().includes(kw) ||
        p.skus.some((s) => s.code.toLowerCase().includes(kw)),
    );
  }, [products, keyword]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">商品管理</h1>
          <p className="mt-0.5 text-sm leading-[1.75] text-slate-500">
            商品主檔與 SKU 規格矩陣；點商品進入編輯，規格增刪時矩陣保留既有價格與庫存。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="amber">合成資料 mock</Badge>
          <Can permission="products:edit">
            <Link href="/products/new" className={buttonClassName()}>
              ＋ 新增商品
            </Link>
          </Can>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="搜尋商品"
          placeholder="搜尋商品名稱、分類、品牌或 SKU 編碼"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          className="min-h-11 min-w-0 flex-1 sm:w-80 sm:flex-none lg:min-h-9"
        />
        <span className="w-full text-sm text-slate-500 sm:w-auto" data-testid="product-count">
          共 {filtered.length} 項商品
        </span>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState title="沒有符合的商品" description="換個關鍵字，或新增一項商品。" />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:overflow-x-auto">
          <div className={`${tableHeaderClass} ${COLUMNS} hidden min-w-[900px] py-2.5 lg:grid`}>
            <span>商品</span>
            <span>分類</span>
            <span>狀態</span>
            <span className="text-right">SKU 數</span>
            <span className="text-right">價格區間</span>
            <span className="text-right">總庫存</span>
            <span>更新時間</span>
            <span className="text-right">操作</span>
          </div>
          {filtered.map((product) => {
            const summary = summarizeMatrix(product.skus);
            return (
              <div
                key={product.id}
                data-testid="product-row"
                className={`${tableRowClass} ${COLUMNS} grid-cols-[1fr_auto] gap-y-2 py-3 lg:min-w-[900px] lg:gap-y-0`}
              >
                <span className="min-w-0">
                  <Link
                    href={`/products/${product.id}`}
                    className="font-medium text-slate-800 hover:text-teal-700 hover:underline"
                  >
                    {product.name}
                  </Link>
                  <span className="block truncate text-xs text-slate-500">
                    {product.brand}・
                    {(product.dimensions ?? []).length > 0
                      ? product.dimensions
                          .map((d) => `${d.name}（${(d.values ?? []).length}）`)
                          .join(" × ")
                      : "單一規格"}
                  </span>
                </span>
                <span className="hidden lg:block">{product.category}</span>
                <span className="justify-self-end lg:justify-self-start">
                  <Badge tone={product.status === "active" ? "emerald" : "slate"}>
                    {PRODUCT_STATUS_LABEL[product.status]}
                  </Badge>
                </span>
                <span className="hidden text-right tabular-nums lg:block">
                  {summary.enabled}/{summary.total}
                </span>
                <span className="min-w-0 font-medium tabular-nums lg:text-right lg:font-normal">
                  <span>{priceRangeLabel(product, role)}</span>
                  <span className="mt-0.5 block text-xs font-normal text-slate-500 lg:hidden">
                    SKU {summary.enabled}/{summary.total}・庫存{" "}
                    {summary.totalStock.toLocaleString("zh-TW")}
                  </span>
                </span>
                <span className="hidden text-right tabular-nums lg:block">
                  {summary.totalStock.toLocaleString("zh-TW")}
                </span>
                <span className="hidden text-slate-500 lg:block">
                  {formatDateTime(product.updatedAt)}
                </span>
                <span className="justify-self-end lg:text-right">
                  <Link
                    href={`/products/${product.id}`}
                    className={buttonClassName({ size: "sm", variant: "secondary" })}
                  >
                    {can(role, "products:edit") ? "編輯" : "檢視"}
                  </Link>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
