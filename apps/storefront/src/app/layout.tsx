import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CartProvider } from "@/components/CartProvider";
import { SiteHeader } from "@/components/SiteHeader";
import { WebVitalsMount } from "@/components/WebVitalsMount";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/catalog";
import { ADMIN_URL, ALLOW_INDEXING, STOREFRONT_URL } from "@/lib/site-config";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(STOREFRONT_URL),
  title: {
    default: `${SITE_NAME}｜電商前台展示`,
    template: `%s｜${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "zh_TW",
    title: `${SITE_NAME}｜電商前台展示`,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME}｜電商前台展示`,
    description: SITE_DESCRIPTION,
  },
  robots: ALLOW_INDEXING ? { index: true, follow: true } : { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-Hant-TW">
      <body className="min-h-screen bg-background text-foreground antialiased">
        <CartProvider>
          <SiteHeader />
          <main>{children}</main>
          <footer className="border-t border-slate-200 bg-white">
            <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 pb-20 pt-8 text-sm leading-[1.75] text-slate-500 sm:px-6">
              <p className="font-semibold text-slate-700">CommerceOps Storefront（展示專案）</p>
              <p>
                {
                  "本站所有商品、價格與庫存皆為合成 mock 資料，圖片為程式產生的佔位圖，不連真實後端、金流或物流。"
                }{" "}
                <a
                  href={ADMIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-teal-700 underline underline-offset-4 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  <span>後台管理 Demo</span>
                  <span aria-hidden>↗</span>
                  <span className="sr-only">（新分頁開啟）</span>
                </a>
              </p>
            </div>
          </footer>
          <WebVitalsMount />
        </CartProvider>
      </body>
    </html>
  );
}
