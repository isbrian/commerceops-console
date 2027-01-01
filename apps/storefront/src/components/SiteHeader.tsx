"use client";

import Link from "next/link";
import { Badge } from "@commerceops/ui";
import { useCart } from "@/components/CartProvider";

/** 消費者向前台 header：與 admin 同品牌（深藍 + teal），但版面是商店而非後台。 */
export function SiteHeader() {
  const { count } = useCart();
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">
            CO
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block whitespace-nowrap text-[15px] font-bold text-slate-900">
              CommerceOps
            </span>
            <span className="block truncate text-xs text-slate-500">Storefront 展示前台</span>
          </span>
        </Link>
        <nav className="flex shrink-0 items-center gap-2 text-sm sm:gap-3" aria-label="主導覽">
          <Link
            href="/"
            className="hidden shrink-0 whitespace-nowrap font-medium text-slate-600 hover:text-teal-700 sm:block"
          >
            全部商品
          </Link>
          <span className="shrink-0 whitespace-nowrap">
            <Badge tone="amber">
              <span className="sm:hidden">mock 資料</span>
              <span className="hidden sm:inline">合成 mock 資料</span>
            </Badge>
          </span>
          <span className="relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 px-2.5 py-1.5 font-medium text-slate-700 sm:px-3">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M3 4h2l2.4 12.2a1.5 1.5 0 0 0 1.5 1.2h8.9a1.5 1.5 0 0 0 1.5-1.2L21 8H6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="10" cy="21" r="1.4" fill="currentColor" />
              <circle cx="18" cy="21" r="1.4" fill="currentColor" />
            </svg>
            <span className="sr-only sm:not-sr-only">購物車</span>
            <span
              data-testid="cart-count"
              aria-hidden="true"
              className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-teal-700 px-1 text-xs font-bold text-white"
            >
              {count}
            </span>
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              購物車目前共 {count} 件商品
            </span>
          </span>
        </nav>
      </div>
    </header>
  );
}
