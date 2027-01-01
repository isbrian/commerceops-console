import { Fragment } from "react";
import type { Metadata } from "next";
import { Badge } from "@commerceops/ui";
import { ProductCard } from "@/components/ProductCard";
import { listActiveProducts, SITE_DESCRIPTION, SITE_NAME } from "@/lib/catalog";

/**
 * 首頁商品列表：SSG 預渲染 + ISR（每小時 revalidate）。
 * 商品目錄變動頻率低，靜態頁面換取最佳 LCP 與 SEO；
 * 後台改商品時真實環境以 revalidateTag 主動失效，見 ADR-0004。
 */
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "全部商品",
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    title: `全部商品｜${SITE_NAME}`,
    description: SITE_DESCRIPTION,
    url: "/",
  },
};

export default function HomePage() {
  const products = listActiveProducts();
  const categories = [...new Set(products.map((p) => p.category))];

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <section className="py-10 sm:py-14">
        <Badge tone="blue">SSG 預渲染・ISR 每小時更新</Badge>
        <h1 className="mt-4 max-w-2xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          {["品牌接單、", "庫存到出貨，", "一個平台搞定"].map((phrase, idx) => (
            <Fragment key={phrase}>
              {idx > 0 ? <wbr /> : null}
              <span className="whitespace-nowrap">{phrase}</span>
            </Fragment>
          ))}
        </h1>
        <p className="mt-4 max-w-2xl leading-[1.75] text-slate-600">
          這是 CommerceOps 電商整合平台的消費者前台：商品頁在 build 時靜態產生，規格選擇即時對應 SKU
          價格與庫存。以下商品皆為合成 mock 資料。
        </p>
        <div className="mt-6 flex flex-wrap gap-2" aria-label="商品分類">
          {categories.map((category) => (
            <span
              key={category}
              className="rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700"
            >
              {category}
            </span>
          ))}
        </div>
      </section>

      <section aria-label="上架商品列表">
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="text-xl font-bold text-slate-900">上架商品</h2>
          <p className="text-sm text-slate-500">共 {products.length} 項（下架商品不顯示）</p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product, i) => (
            <ProductCard key={product.id} product={product} priority={i < 2} />
          ))}
        </div>
      </section>
    </div>
  );
}
