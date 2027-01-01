import Link from "next/link";
import { EmptyState } from "@commerceops/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <EmptyState
        title="找不到這項商品"
        description="商品可能已下架或網址有誤。回到首頁看看其他上架商品。"
      />
      <p className="text-center">
        <Link
          href="/"
          className="inline-flex rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
        >
          回到全部商品
        </Link>
      </p>
    </div>
  );
}
