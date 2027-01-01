import type { MetadataRoute } from "next";
import { ALLOW_INDEXING, STOREFRONT_URL } from "@/lib/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: ALLOW_INDEXING ? { userAgent: "*", allow: "/" } : { userAgent: "*", disallow: "/" },
    sitemap: `${STOREFRONT_URL}/sitemap.xml`,
  };
}
