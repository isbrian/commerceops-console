import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/ProductCard";
import { ProductPurchase } from "@/components/ProductPurchase";
import {
  getActiveProduct,
  listActiveProducts,
  productImageSrc,
  relatedProducts,
  SITE_NAME,
} from "@/lib/catalog";
import { STOREFRONT_URL } from "@/lib/site-config";
import { formatTwd, isSellable, priceRange } from "@/lib/selection";

/**
 * 商品詳情：generateStaticParams 預渲染全部上架商品（SSG），
 * dynamicParams=false 讓不存在/未上架商品直接 404，不打 server 渲染。
 * ISR 每小時 revalidate；後台改價/下架時真實環境以 revalidatePath 主動失效。
 */
export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return listActiveProducts().map((product) => ({ id: product.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const product = getActiveProduct(id);
  if (!product) return { title: "找不到商品", robots: { index: false, follow: false } };

  const range = priceRange(product);
  const description = `${product.description} ${range ? `售價 ${formatTwd(range.min)} 起。` : ""}（合成 mock 商品）`;
  const image = productImageSrc(product);
  return {
    title: product.name,
    description,
    alternates: { canonical: `/products/${product.id}` },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "zh_TW",
      title: `${product.name}｜${SITE_NAME}`,
      description,
      url: `/products/${product.id}`,
      images: [{ url: image, width: 1200, height: 900, alt: `${product.name} 商品圖（mock）` }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name}｜${SITE_NAME}`,
      description,
      images: [image],
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = getActiveProduct(id);
  if (!product) notFound();

  const range = priceRange(product);
  const anySellable = product.skus.some(isSellable);
  const firstSellable = product.skus.find(isSellable) ?? product.skus[0];
  const related = relatedProducts(product);

  // JSON-LD Product 結構化資料（mock 價格/庫存，頁面亦有標示）
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    category: product.category,
    brand: { "@type": "Brand", name: product.brand },
    image: `${STOREFRONT_URL}${productImageSrc(product)}`,
    sku: firstSellable?.code,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "TWD",
      lowPrice: range?.min,
      highPrice: range?.max,
      offerCount: product.skus.filter((s) => s.enabled).length,
      availability: anySellable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${STOREFRONT_URL}/products/${product.id}`,
    },
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <nav aria-label="麵包屑" className="py-5 text-sm text-slate-500">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-teal-700">
              首頁
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>{product.category}</li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="font-medium text-slate-800">
            {product.name}
          </li>
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2">
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-sm">
          <Image
            src={productImageSrc(product)}
            alt={`${product.name} 商品圖（mock 佔位圖）`}
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            priority
            className="object-cover"
          />
        </div>
        <ProductPurchase product={product} />
      </div>

      <section className="mt-14 rounded-2xl border border-slate-200 bg-white px-6 py-5">
        <h2 className="text-base font-bold text-slate-900">商品規格一覽</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          {product.dimensions.map((dim) => (
            <div key={dim.name} className="flex gap-3">
              <dt className="w-20 shrink-0 font-medium text-slate-500">{dim.name}</dt>
              <dd className="text-slate-800">{dim.values.join("、")}</dd>
            </div>
          ))}
          <div className="flex gap-3">
            <dt className="w-20 shrink-0 font-medium text-slate-500">品牌</dt>
            <dd className="text-slate-800">{product.brand}</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-20 shrink-0 font-medium text-slate-500">分類</dt>
            <dd className="text-slate-800">{product.category}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs leading-[1.75] text-slate-500">
          規格、價格與庫存皆為合成 mock 資料，圖片為程式產生的佔位圖。
        </p>
      </section>

      {related.length > 0 ? (
        <section aria-label="相關商品" className="mt-14">
          <h2 className="mb-5 text-xl font-bold text-slate-900">相關商品</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
