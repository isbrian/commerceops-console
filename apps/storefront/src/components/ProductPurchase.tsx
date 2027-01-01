"use client";

import { useMemo, useRef, useState } from "react";
import type { Product } from "@commerceops/api-client";
import { Badge, Button, cn } from "@commerceops/ui";
import { useCart } from "@/components/CartProvider";
import {
  defaultSelection,
  findSku,
  formatTwd,
  isSellable,
  optionState,
  type OptionState,
  type Selection,
} from "@/lib/selection";

/**
 * 商品購買區（Client Component 邊界）：只接收單一商品 props，
 * 規格選擇/數量/加入購物車在 client 互動，其餘頁面內容維持 SSG。
 * 缺貨與停用組合不可選並明確標示原因。
 */

const OPTION_LABEL: Record<OptionState, string | null> = {
  available: null,
  "out-of-stock": "缺貨",
  disabled: "停用",
  unavailable: "無此組合",
};

export function ProductPurchase({ product }: { product: Product }) {
  const { addToCart } = useCart();
  const [selection, setSelection] = useState<Selection>(() => defaultSelection(product));
  const [qty, setQty] = useState(1);

  const sku = useMemo(() => findSku(product, selection), [product, selection]);
  const sellable = sku ? isSellable(sku) : false;
  const maxQty = sku && sellable ? Math.min(sku.stock, 99) : 1;

  const radioRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const choose = (dimensionIndex: number, value: string) => {
    setSelection((prev) => prev.map((v, i) => (i === dimensionIndex ? value : v)));
    setQty(1);
  };

  const handleRadioKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    dimIndex: number,
    valueIndex: number,
    values: string[],
  ) => {
    let step = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") step = 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") step = -1;
    if (step === 0) return;

    e.preventDefault();
    const len = values.length;
    for (let offset = 1; offset <= len; offset++) {
      const nextIndex = (valueIndex + step * offset + len) % len;
      const nextValue = values[nextIndex]!;
      const nextState = optionState(product, selection, dimIndex, nextValue);
      const isNextDisabled = nextState !== "available" && selection[dimIndex] !== nextValue;
      if (!isNextDisabled) {
        choose(dimIndex, nextValue);
        radioRefs.current[`${dimIndex}:${nextIndex}`]?.focus();
        return;
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="emerald">{product.category}</Badge>
          <span className="text-sm font-medium text-slate-500">{product.brand}</span>
          <Badge tone="amber">mock 商品</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">{product.name}</h1>
        <p className="leading-[1.75] text-slate-600">{product.description}</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
        <p className="text-sm text-slate-500">
          {sku ? (
            <>
              已選規格：
              <span className="font-medium text-slate-800">
                {sku.values.join(" / ") || "單一規格"}
              </span>
              <span className="ml-2 font-mono text-xs text-slate-500">{sku.code}</span>
            </>
          ) : (
            "此規格組合不存在，請重新選擇"
          )}
        </p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <span data-testid="sku-price" className="text-3xl font-bold text-slate-900">
            {sku ? formatTwd(sku.price) : "—"}
          </span>
          {sku ? (
            sellable ? (
              <span className="text-sm font-medium text-emerald-700">庫存 {sku.stock} 件</span>
            ) : (
              <span className="text-sm font-medium text-rose-600">
                {!sku.enabled ? "此規格已停用" : "此規格缺貨"}
              </span>
            )
          ) : null}
        </p>
      </div>

      {product.dimensions.map((dim, dimIndex) => (
        <fieldset key={dim.name} className="space-y-2.5">
          <legend className="text-sm font-semibold text-slate-800">{dim.name}</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={dim.name}>
            {dim.values.map((value, valueIndex) => {
              const state = optionState(product, selection, dimIndex, value);
              const selected = selection[dimIndex] === value;
              const isDisabled = state !== "available" && !selected;
              const label = OPTION_LABEL[state];
              return (
                <button
                  key={value}
                  ref={(el) => {
                    radioRefs.current[`${dimIndex}:${valueIndex}`] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-disabled={isDisabled ? "true" : undefined}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => {
                    if (!isDisabled) choose(dimIndex, value);
                  }}
                  onKeyDown={(e) => handleRadioKeyDown(e, dimIndex, valueIndex, dim.values)}
                  className={cn(
                    "rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors motion-reduce:transition-none",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-1",
                    selected
                      ? "border-teal-600 bg-teal-50 text-teal-800 ring-1 ring-teal-600"
                      : "border-slate-300 bg-white text-slate-700 hover:border-teal-500 hover:text-teal-700",
                    isDisabled && "cursor-not-allowed opacity-45 line-through decoration-slate-400",
                  )}
                >
                  {value}
                  {label ? <span className="ml-1.5 text-xs font-normal">（{label}）</span> : null}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="qty" className="mb-1 block text-sm font-semibold text-slate-800">
            數量
          </label>
          <div className="flex items-center rounded-lg border border-slate-300 bg-white">
            <button
              type="button"
              aria-label="減少數量"
              disabled={qty <= 1}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="h-10 w-10 text-lg text-slate-600 disabled:opacity-35"
            >
              −
            </button>
            <input
              id="qty"
              data-testid="qty"
              type="number"
              min={1}
              max={maxQty}
              value={qty}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (Number.isFinite(next)) setQty(Math.min(maxQty, Math.max(1, Math.floor(next))));
              }}
              className="h-10 w-14 border-x border-slate-200 text-center text-sm font-medium tabular-nums focus:outline-none"
            />
            <button
              type="button"
              aria-label="增加數量"
              disabled={qty >= maxQty}
              onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
              className="h-10 w-10 text-lg text-slate-600 disabled:opacity-35"
            >
              +
            </button>
          </div>
        </div>
        <Button
          type="button"
          disabled={!sellable}
          onClick={() => sku && addToCart(`${product.name}（${sku.values.join(" / ")}）`, qty)}
          className="h-10 px-6"
        >
          {sellable ? "加入購物車" : "此規格不可購買"}
        </Button>
        <p className="pb-2 text-xs leading-[1.75] text-slate-500">
          展示用 mock，不做真結帳、不收任何款項。
        </p>
      </div>
    </div>
  );
}
