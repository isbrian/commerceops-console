import { storefrontCatalog, type Product } from "@commerceops/api-client";

/**
 * Storefront server 端目錄存取。
 * 只在 Server Component / generateStaticParams / sitemap 使用；
 * client component 不可 import 本檔（會把 mock 目錄拉進 client bundle），
 * 它們只接收單一商品 props。真實環境此層換成目錄 API + fetch cache tag，
 * 後台改商品時 revalidateTag 失效，見 docs/adr/0004-storefront-ssg-seo.md。
 */

export const SITE_NAME = "CommerceOps Storefront";
export const SITE_DESCRIPTION =
  "CommerceOps 電商整合平台的消費者前台展示：SSG 商品頁、規格選擇與 SEO 結構化資料。所有商品皆為合成 mock 資料。";

export function listActiveProducts(): Product[] {
  return storefrontCatalog.listActiveProducts();
}

export function getActiveProduct(id: string): Product | null {
  return storefrontCatalog.getActiveProduct(id);
}

/** 商品圖：storefront public 本機資產（程式產生的 mock 佔位圖）。 */
export function productImageSrc(product: Product): string {
  return `/images/${product.id}.png`;
}

export function relatedProducts(product: Product, limit = 3): Product[] {
  const others = listActiveProducts().filter((p) => p.id !== product.id);
  const sameCategory = others.filter((p) => p.category === product.category);
  const rest = others.filter((p) => p.category !== product.category);
  return [...sameCategory, ...rest].slice(0, limit);
}
