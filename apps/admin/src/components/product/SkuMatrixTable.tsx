"use client";

import { useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { Button, EmptyState, Input, cn } from "@commerceops/ui";
import type { ProductFormValues } from "@/lib/product-schema";
import { applyBatchValues, summarizeMatrix } from "@/lib/sku-matrix";

/**
 * SKU 矩陣表格：逐列編輯編碼/售價/庫存/啟用，支援勾選與批次填值。
 * 列級錯誤（schema superRefine 指到 skus[i].欄位）在此高亮顯示，
 * 父層的錯誤摘要可捲動定位到對應列。
 */
export function SkuMatrixTable() {
  const {
    register,
    watch,
    setValue,
    formState: { errors },
  } = useFormContext<ProductFormValues>();
  const dimensions = watch("dimensions") ?? [];
  const watchedSkus = watch("skus");
  const skus = useMemo(() => watchedSkus ?? [], [watchedSkus]);
  const summary = useMemo(() => summarizeMatrix(skus), [skus]);
  // React row key 必須唯一：正常情況 sku.key 即唯一，但損壞草稿/轉換中途
  // 可能出現缺 key 或重複 key，這裡補上序號避免 key 警告與列狀態錯位
  const rowKeys = useMemo(() => {
    const seen = new Map<string, number>();
    return skus.map((sku, i) => {
      const base = sku.key || `row-${i}`;
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      return count === 0 ? base : `${base}#${count}`;
    });
  }, [skus]);

  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [batchPrice, setBatchPrice] = useState("");
  const [batchStock, setBatchStock] = useState("");
  const [batchError, setBatchError] = useState("");

  const allSelected = skus.length > 0 && skus.every((s) => selected.has(s.key));

  const toggleRow = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const applyBatch = (scope: "all" | "selected") => {
    const patch: { price?: number; stock?: number } = {};
    if (batchPrice.trim() !== "") {
      const price = Number(batchPrice);
      if (!Number.isFinite(price) || price <= 0) {
        setBatchError("批次售價必須是大於 0 的數字");
        return;
      }
      patch.price = price;
    }
    if (batchStock.trim() !== "") {
      const stock = Number(batchStock);
      if (!Number.isInteger(stock) || stock < 0) {
        setBatchError("批次庫存必須是 ≥ 0 的整數");
        return;
      }
      patch.stock = stock;
    }
    if (patch.price === undefined && patch.stock === undefined) {
      setBatchError("請先輸入要批次套用的售價或庫存");
      return;
    }
    if (scope === "selected" && selected.size === 0) {
      setBatchError("尚未勾選任何列");
      return;
    }
    setBatchError("");
    setValue("skus", applyBatchValues(skus, patch, scope === "all" ? null : selected), {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const cellInputClass = (hasError: boolean) =>
    cn(
      "h-8 w-full px-2 text-right tabular-nums",
      hasError && "border-rose-400 ring-2 ring-rose-500/20",
    );

  return (
    <div className="space-y-3">
      {/* 批次填值工具列 */}
      <div className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 px-3 py-2.5">
        <div>
          <label htmlFor="batch-price" className="mb-0.5 block text-xs font-medium text-slate-500">
            批次售價
          </label>
          <Input
            id="batch-price"
            data-testid="batch-price"
            type="number"
            min={1}
            placeholder="例如 520"
            value={batchPrice}
            onChange={(e) => setBatchPrice(e.target.value)}
            className="h-8 w-28"
          />
        </div>
        <div>
          <label htmlFor="batch-stock" className="mb-0.5 block text-xs font-medium text-slate-500">
            批次庫存
          </label>
          <Input
            id="batch-stock"
            data-testid="batch-stock"
            type="number"
            min={0}
            step={1}
            placeholder="例如 50"
            value={batchStock}
            onChange={(e) => setBatchStock(e.target.value)}
            className="h-8 w-28"
          />
        </div>
        <Button type="button" size="sm" variant="secondary" onClick={() => applyBatch("all")}>
          套用到全部
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={selected.size === 0}
          onClick={() => applyBatch("selected")}
        >
          套用到勾選列（{selected.size}）
        </Button>
        {batchError && (
          <span className="text-xs text-rose-600" role="alert">
            {batchError}
          </span>
        )}
      </div>

      {skus.length === 0 ? (
        <EmptyState
          title="矩陣為空"
          description="每個規格維度至少需要一個值，加入後會自動展開 SKU 組合。"
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="w-10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="全選 SKU 列"
                    checked={allSelected}
                    onChange={(e) =>
                      setSelected(e.target.checked ? new Set(skus.map((s) => s.key)) : new Set())
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                </th>
                <th className="px-3 py-2.5">規格組合</th>
                <th className="w-48 px-3 py-2.5">SKU 編碼</th>
                <th className="w-32 px-3 py-2.5 text-right">售價（NT$）</th>
                <th className="w-28 px-3 py-2.5 text-right">庫存</th>
                <th className="w-20 px-3 py-2.5 text-center">啟用</th>
              </tr>
            </thead>
            <tbody>
              {skus.map((sku, i) => {
                const rowErrors = errors.skus?.[i];
                const hasRowError = Boolean(
                  rowErrors?.code || rowErrors?.price || rowErrors?.stock,
                );
                return (
                  <tr
                    key={rowKeys[i]}
                    id={`sku-row-${i}`}
                    data-testid="sku-row"
                    className={cn(
                      "border-t border-slate-100",
                      hasRowError && "bg-rose-50/70",
                      !sku.enabled && "opacity-55",
                    )}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`勾選第 ${i + 1} 列`}
                        checked={selected.has(sku.key)}
                        onChange={() => toggleRow(sku.key)}
                        className="h-4 w-4 accent-teal-600"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-medium text-slate-700">
                        {(sku.values ?? []).length > 0 ? sku.values.join(" / ") : "單一規格"}
                      </span>
                      {dimensions.length > 0 && (
                        <span className="block text-xs text-slate-500">
                          {dimensions.map((d) => d.name || "（未命名）").join(" × ")}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        aria-label={`第 ${i + 1} 列 SKU 編碼`}
                        aria-invalid={Boolean(rowErrors?.code)}
                        className={cn(
                          "h-8 w-full px-2 font-mono text-[13px]",
                          rowErrors?.code && "border-rose-400 ring-2 ring-rose-500/20",
                        )}
                        {...register(`skus.${i}.code`)}
                      />
                      {rowErrors?.code && (
                        <p className="mt-1 text-xs text-rose-600">{rowErrors.code.message}</p>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        min={0}
                        aria-label={`第 ${i + 1} 列售價`}
                        aria-invalid={Boolean(rowErrors?.price)}
                        className={cellInputClass(Boolean(rowErrors?.price))}
                        {...register(`skus.${i}.price`, { valueAsNumber: true })}
                      />
                      {rowErrors?.price && (
                        <p className="mt-1 text-right text-xs text-rose-600">
                          {rowErrors.price.message}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        aria-label={`第 ${i + 1} 列庫存`}
                        aria-invalid={Boolean(rowErrors?.stock)}
                        className={cellInputClass(Boolean(rowErrors?.stock))}
                        {...register(`skus.${i}.stock`, { valueAsNumber: true })}
                      />
                      {rowErrors?.stock && (
                        <p className="mt-1 text-right text-xs text-rose-600">
                          {rowErrors.stock.message}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`第 ${i + 1} 列啟用`}
                        className="h-4 w-4 accent-teal-600"
                        {...register(`skus.${i}.enabled`)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 摘要列 */}
      <div
        data-testid="matrix-summary"
        className="flex flex-wrap gap-x-6 gap-y-1 rounded-lg bg-slate-900 px-4 py-2.5 text-sm text-slate-200"
      >
        <span>
          SKU 總數 <strong className="text-white">{summary.total}</strong>
        </span>
        <span>
          啟用 <strong className="text-white">{summary.enabled}</strong>
        </span>
        <span>
          啟用總庫存{" "}
          <strong className="text-white">{summary.totalStock.toLocaleString("zh-TW")}</strong>
        </span>
        <span>
          價格區間{" "}
          <strong className="text-white">
            {summary.priceRange
              ? summary.priceRange.min === summary.priceRange.max
                ? `NT$ ${summary.priceRange.min.toLocaleString("zh-TW")}`
                : `NT$ ${summary.priceRange.min.toLocaleString("zh-TW")} – ${summary.priceRange.max.toLocaleString("zh-TW")}`
              : "—"}
          </strong>
        </span>
      </div>
      {errors.skus?.message && (
        <p className="text-sm text-rose-600" role="alert">
          {errors.skus.message}
        </p>
      )}
    </div>
  );
}
