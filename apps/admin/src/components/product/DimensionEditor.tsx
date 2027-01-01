"use client";

import { useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Badge, Button, Input, cn } from "@commerceops/ui";
import { MAX_DIMENSIONS, type ProductFormValues } from "@/lib/product-schema";

/**
 * 規格維度編輯器：最多 3 個維度，值以 tag 輸入（Enter 或按鈕加入）。
 * 值重複在加入當下就擋下並提示（schema 也會再驗一次，防草稿還原等其他路徑）。
 * 維度/值變動後，父層 effect 依組合 key 重新展開矩陣並保留既有列資料。
 */
export function DimensionEditor() {
  const {
    control,
    register,
    watch,
    setValue,
    formState: { errors },
  } = useFormContext<ProductFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: "dimensions" });
  const dimensions = watch("dimensions") ?? [];
  const [draftInputs, setDraftInputs] = useState<Record<number, string>>({});
  const [localErrors, setLocalErrors] = useState<Record<number, string>>({});

  const addValue = (index: number) => {
    const raw = (draftInputs[index] ?? "").trim();
    if (!raw) return;
    const values = dimensions[index]?.values ?? [];
    if (values.some((v) => v.trim().toLowerCase() === raw.toLowerCase())) {
      setLocalErrors((prev) => ({ ...prev, [index]: `規格值「${raw}」已存在，不可重複` }));
      return;
    }
    setLocalErrors((prev) => ({ ...prev, [index]: "" }));
    setValue(`dimensions.${index}.values`, [...values, raw], {
      shouldDirty: true,
      shouldValidate: true,
    });
    setDraftInputs((prev) => ({ ...prev, [index]: "" }));
  };

  const removeValue = (index: number, valueIndex: number) => {
    const values = dimensions[index]?.values ?? [];
    setValue(
      `dimensions.${index}.values`,
      values.filter((_, j) => j !== valueIndex),
      { shouldDirty: true, shouldValidate: true },
    );
  };

  return (
    <div className="space-y-4">
      {fields.length === 0 && (
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm leading-[1.75] text-slate-500">
          目前無規格維度，商品以單一 SKU 販售。新增維度後矩陣會自動展開。
        </p>
      )}
      {fields.map((field, i) => {
        const dimError = errors.dimensions?.[i];
        return (
          <div key={field.id} className="rounded-lg border border-slate-200 p-4">
            <div className="flex flex-wrap items-start gap-3">
              <div className="w-full sm:w-44">
                <label
                  htmlFor={`dimension-name-${i}`}
                  className="mb-1 block text-xs font-medium text-slate-500"
                >
                  維度 {i + 1} 名稱
                </label>
                <Input
                  id={`dimension-name-${i}`}
                  placeholder="例如：顏色"
                  aria-invalid={Boolean(dimError?.name)}
                  className={cn(
                    "w-full",
                    dimError?.name && "border-rose-400 ring-2 ring-rose-500/20",
                  )}
                  {...register(`dimensions.${i}.name`)}
                />
                {dimError?.name && (
                  <p className="mt-1 text-xs text-rose-600">{dimError.name.message}</p>
                )}
              </div>
              <div className="w-full min-w-0 sm:min-w-[260px] sm:flex-1">
                <label
                  htmlFor={`dimension-value-${i}`}
                  className="mb-1 block text-xs font-medium text-slate-500"
                >
                  規格值（Enter 加入）
                </label>
                <div className="flex gap-2">
                  <Input
                    id={`dimension-value-${i}`}
                    data-testid={`dimension-value-input-${i}`}
                    placeholder="輸入後按 Enter，例如：霧綠色"
                    value={draftInputs[i] ?? ""}
                    onChange={(e) => setDraftInputs((prev) => ({ ...prev, [i]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        addValue(i);
                      }
                    }}
                    className="min-w-0 flex-1"
                  />
                  <Button type="button" variant="secondary" onClick={() => addValue(i)}>
                    加入
                  </Button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(dimensions[i]?.values ?? []).map((value, j) => (
                    <span
                      key={`${value}-${j}`}
                      className="inline-flex items-center gap-1 rounded-full bg-teal-50 py-0.5 pl-2.5 pr-1 text-[13px] font-medium text-teal-800 ring-1 ring-inset ring-teal-600/25"
                    >
                      {value}
                      <button
                        type="button"
                        aria-label={`移除規格值 ${value}`}
                        onClick={() => removeValue(i, j)}
                        className="flex h-4 w-4 items-center justify-center rounded-full text-teal-600 hover:bg-teal-100 hover:text-teal-900"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                  {(dimensions[i]?.values ?? []).length === 0 && (
                    <span className="text-[13px] text-amber-600">尚無規格值，矩陣暫時為空</span>
                  )}
                </div>
                {(localErrors[i] || dimError?.values?.message) && (
                  <p className="mt-1.5 text-xs text-rose-600" role="alert">
                    {localErrors[i] || dimError?.values?.message}
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-rose-600 hover:bg-rose-50 sm:mt-5"
                onClick={() => remove(i)}
              >
                刪除維度
              </Button>
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={fields.length >= MAX_DIMENSIONS}
          onClick={() => append({ name: "", values: [] })}
        >
          ＋ 新增維度
        </Button>
        <Badge tone="slate">
          {fields.length} / {MAX_DIMENSIONS} 個維度
        </Badge>
        <span className="text-xs text-slate-500">
          增刪值時矩陣自動重新展開，既有組合的價格與庫存會保留。
        </span>
      </div>
    </div>
  );
}
