import type { MetadataRoute } from "next";

/** Admin 後台一律禁止搜尋引擎爬取與索引。 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
  };
}
