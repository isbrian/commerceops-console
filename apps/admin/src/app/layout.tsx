import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { Providers } from "@/components/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "CommerceOps Console｜電商營運中台（展示專案）",
  description: "Next.js 電商後台 + WMS 揀貨台前端架構展示，資料全為合成 mock。",
  robots: { index: false, follow: false },
};

/**
 * Server Component 殼層：metadata 與版型在 server 產出，
 * 互動（角色、即時推播、查詢快取）收在 client component 邊界內。
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
