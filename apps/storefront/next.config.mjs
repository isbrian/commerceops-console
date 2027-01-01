import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isStandalone = process.env.NEXT_OUTPUT === "standalone";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // workspace packages 直接吃 TS source（internal packages pattern），與 admin 一致。
  transpilePackages: ["@commerceops/ui", "@commerceops/api-client"],
  images: {
    // 本機 public 商品圖走 next/image 最佳化（AVIF/WebP + srcset），不外連圖床。
    formats: ["image/avif", "image/webp"],
  },
  // 僅在 Docker 建置（NEXT_OUTPUT=standalone）啟用 standalone 與 monorepo root 追蹤，
  // 避免本機 next start 與 Vercel 部署出現不相容警告。
  ...(isStandalone
    ? {
        output: "standalone",
        outputFileTracingRoot: path.join(__dirname, "../../"),
      }
    : {}),
};

export default nextConfig;
