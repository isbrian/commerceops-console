import type { MetadataRoute } from "next";
import { listActiveProducts } from "@/lib/catalog";
import { STOREFRONT_URL } from "@/lib/site-config";

/** Sitemap：首頁 + 全部上架商品（下架商品不進 sitemap，與 SSG 範圍一致）。 */
export const revalidate = 3600;

export default function sitemap(): MetadataRoute.Sitemap {
  const products = listActiveProducts();
  return [
    {
      url: `${STOREFRONT_URL}/`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
    ...products.map((product) => ({
      url: `${STOREFRONT_URL}/products/${product.id}`,
      lastModified: new Date(product.updatedAt),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
