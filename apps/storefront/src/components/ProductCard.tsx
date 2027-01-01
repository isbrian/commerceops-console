import Image from "next/image";
import Link from "next/link";
import type { Product } from "@commerceops/api-client";
import { Badge } from "@commerceops/ui";
import { productImageSrc } from "@/lib/catalog";
import { formatTwd, sellablePriceRange } from "@/lib/selection";

/**
 * 商品卡（Server Component）：next/image 固定 aspect ratio 避免 CLS，
 * 首屏卡片 priority、其餘 lazy（由呼叫端決定）。
 */
export function ProductCard({
  product,
  priority = false,
}: {
  product: Product;
  priority?: boolean;
}) {
  const range = sellablePriceRange(product);
  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-md">
      <Link href={`/products/${product.id}`} className="block">
        <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
          <Image
            src={productImageSrc(product)}
            alt={`${product.name} 商品圖（mock 佔位圖）`}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            priority={priority}
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </div>
        <div className="space-y-2 px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {product.brand}
            </span>
            <Badge tone="emerald">{product.category}</Badge>
          </div>
          <h2 className="text-base font-semibold text-slate-900 group-hover:text-teal-700">
            {product.name}
          </h2>
          <p className="line-clamp-2 text-sm leading-[1.75] text-slate-500">
            {product.description}
          </p>
          <p className="pt-1 text-lg font-bold text-slate-900">
            {range ? (
              <>
                {formatTwd(range.min)}
                {range.max > range.min ? (
                  <span className="text-sm font-medium text-slate-500"> 起</span>
                ) : null}
              </>
            ) : (
              <span className="text-sm font-medium text-rose-600">暫無可售規格</span>
            )}
          </p>
        </div>
      </Link>
    </article>
  );
}
