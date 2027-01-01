"use client";

import { useEffect, useState, type ComponentType } from "react";

interface WebVitalsMountProps {
  leftOffsetClass?: string;
}

/**
 * 極小掛載殼（進入 First Load JS）：
 * 不靜態引入 @commerceops/ui/web-vitals 或 next/dynamic runtime，
 * 僅在 client mount 後以原生動態 import() 載入單一延後 chunk。
 */
// ponytail: native: ES dynamic import() + useEffect 取代 next/dynamic 省去 loadable runtime (~1.1 kB gzip) | upgrade if: 需要 SSR fallback 或 Suspense 整合再改回 next/dynamic
export function WebVitalsMount({ leftOffsetClass }: WebVitalsMountProps) {
  const [Client, setClient] = useState<ComponentType<WebVitalsMountProps> | null>(null);

  useEffect(() => {
    let active = true;
    void import("@/components/WebVitalsReporter").then((mod) => {
      if (active) {
        setClient(() => mod.default);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (!Client) return null;
  return <Client leftOffsetClass={leftOffsetClass} />;
}
