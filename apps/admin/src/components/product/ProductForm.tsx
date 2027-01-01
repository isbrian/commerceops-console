"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { FormProvider, useForm, useWatch, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Badge,
  Button,
  buttonClassName,
  Card,
  EmptyState,
  Input,
  Select,
  Skeleton,
  cn,
} from "@commerceops/ui";
import type { Product } from "@commerceops/api-client";
import { DimensionEditor } from "@/components/product/DimensionEditor";
import { SkuMatrixTable } from "@/components/product/SkuMatrixTable";
import { normalizeProductFormValues } from "@/lib/product-draft";
import {
  PRODUCT_CATEGORIES,
  productFormSchema,
  type ProductFormValues,
} from "@/lib/product-schema";
import { useProduct, useSaveProduct } from "@/lib/queries";
import { can } from "@/lib/rbac";
import { expandMatrix } from "@/lib/sku-matrix";
import { useAppStore } from "@/store/useAppStore";

/**
 * 商品表單（新增/編輯共用）：React Hook Form + Zod。
 * - 維度變動 → 依組合 key 重新展開矩陣，保留既有列價格/庫存/編碼
 * - 草稿 debounce 自動保存 localStorage，重新進入提示還原/捨棄
 * - dirty 時攔截 beforeunload 與站內導航
 * - 儲存走 mock API（沿用頂欄「模擬 API 失敗」開關），失敗留在表單不遺失輸入
 * - 唯讀角色：fieldset disabled 停用全部欄位與按鈕
 */

const NEW_DIMENSIONS = [
  { name: "顏色", values: ["黑色", "白色"] },
  { name: "尺寸", values: ["S", "M"] },
];

function newProductDefaults(): ProductFormValues {
  return {
    name: "",
    category: PRODUCT_CATEGORIES[0]!,
    brand: "",
    description: "",
    status: "inactive",
    imageName: "",
    dimensions: structuredClone(NEW_DIMENSIONS),
    skus: expandMatrix(NEW_DIMENSIONS, [], {
      defaultPrice: 490,
      defaultStock: 20,
      codePrefix: "NEW",
    }),
  };
}

function productToForm(product: Product): ProductFormValues {
  const { id: _id, updatedAt: _updatedAt, ...values } = product;
  return structuredClone(values);
}

interface Draft {
  savedAt: string;
  values: ProductFormValues;
}

function flattenErrors(
  errors: FieldErrors<ProductFormValues>,
  prefix = "",
): Array<{ path: string; message: string }> {
  const out: Array<{ path: string; message: string }> = [];
  for (const [key, value] of Object.entries(errors)) {
    if (!value) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (
      typeof value === "object" &&
      "message" in value &&
      typeof value.message === "string" &&
      value.message
    ) {
      out.push({ path, message: value.message });
    } else if (typeof value === "object") {
      out.push(...flattenErrors(value as FieldErrors<ProductFormValues>, path));
    }
  }
  return out;
}

export function ProductForm({ productId }: { productId: string | null }) {
  const router = useRouter();
  const role = useAppStore((s) => s.role);
  const pushToast = useAppStore((s) => s.pushToast);
  const canEdit = can(role, "products:edit");
  const isNew = productId === null;
  const draftKey = `commerceops:product-draft:${productId ?? "new"}`;

  const { data: product, isLoading, isError, error } = useProduct(productId);
  const saveMutation = useSaveProduct();

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: newProductDefaults(),
    mode: "onBlur",
    reValidateMode: "onChange",
  });
  const {
    control,
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { errors, isDirty, isSubmitting, submitCount },
  } = form;

  const [initialized, setInitialized] = useState(isNew);
  const [draftCandidate, setDraftCandidate] = useState<Draft | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState("");
  const initializedRef = useRef(false);
  const suppressDraftRef = useRef(false);

  /* 載入既有商品後初始化表單（只做一次，避免 refetch 蓋掉編輯中內容） */
  useEffect(() => {
    if (isNew || !product || initializedRef.current) return;
    initializedRef.current = true;
    reset(productToForm(product));
    setInitialized(true);
  }, [isNew, product, reset]);

  /* 初始化後檢查本機草稿：有且與目前內容不同 → 提示還原/捨棄，不自動套用 */
  useEffect(() => {
    if (!initialized || !canEdit) return;
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<Draft>;
      // 草稿是外部輸入：結構先正規化修復（缺 values/key 的列補回），
      // 無法修復就丟棄，避免還原時矩陣表格讀到 undefined 直接 crash
      const values = normalizeProductFormValues(parsed.values);
      if (!values || typeof parsed.savedAt !== "string") {
        window.localStorage.removeItem(draftKey);
        return;
      }
      if (JSON.stringify(values) !== JSON.stringify(getValues())) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- 從 localStorage（外部系統）讀草稿，只在表單初始化完成時執行一次
        setDraftCandidate({ savedAt: parsed.savedAt, values });
      }
    } catch {
      window.localStorage.removeItem(draftKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialized, canEdit, draftKey]);

  /* 草稿自動保存（debounce 800ms；只在 dirty 時寫，儲存成功後清除） */
  useEffect(() => {
    if (!initialized || !canEdit) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = form.subscribe({
      formState: { values: true },
      callback: () => {
        if (suppressDraftRef.current) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          if (!form.formState.isDirty) return;
          // 不用 subscribe callback 的 values（DeepPartial，轉換中途可能缺
          // skus[].values/key 等未註冊欄位），改讀完整表單值再存草稿
          const draft: Draft = { savedAt: new Date().toISOString(), values: getValues() };
          window.localStorage.setItem(draftKey, JSON.stringify(draft));
          setDraftSavedAt(draft.savedAt);
        }, 800);
      },
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [form, getValues, initialized, canEdit, draftKey]);

  /* 維度變動 → 重新展開矩陣（組合 key 保留既有列；key 序列沒變就不動表單） */
  const dimensions = useWatch({ control, name: "dimensions" });
  const dimensionsSignature = JSON.stringify(dimensions);
  useEffect(() => {
    if (!initialized) return;
    const dims = JSON.parse(dimensionsSignature) as ProductFormValues["dimensions"];
    // 轉換中途 watch 可能回傳缺 values 的維度（未註冊欄位被 field array
    // 重組時短暫遺失）：這是暫態不是使用者刪值，跳過本輪避免矩陣被清掉，
    // 等形狀完整後 signature 變化會再觸發。values 為 [] 才是真的無值。
    if (!Array.isArray(dims) || dims.some((d) => !d || !Array.isArray(d.values))) return;
    const current = getValues("skus") ?? [];
    const next = expandMatrix(dims, current, { codePrefix: "NEW" });
    const sameKeys =
      next.length === current.length && next.every((row, i) => row.key === current[i]!.key);
    if (!sameKeys) {
      setValue("skus", next, { shouldDirty: true, shouldValidate: false });
    }
  }, [dimensionsSignature, initialized, getValues, setValue]);

  /* dirty 離開攔截：關閉/重整（beforeunload）+ 站內連結點擊確認 */
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest("a");
      const href = anchor?.getAttribute("href");
      if (!href || !href.startsWith("/") || href === window.location.pathname) return;
      if (!window.confirm("表單有未儲存的變更，確定要離開嗎？（草稿已自動保存，下次進入可還原）")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [isDirty]);

  /* 圖片預覽 object URL 清理 */
  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const errorList = useMemo(
    () => (submitCount > 0 ? flattenErrors(errors).slice(0, 8) : []),
    [errors, submitCount],
  );

  const loadingExisting = !isNew && isLoading;
  const loadFailed = !isNew && !isLoading && (isError || !product);

  const restoreDraft = () => {
    if (!draftCandidate) return;
    // keepDefaultValues：還原後與原始值不同 → isDirty 為 true，離開攔截與自動保存照常運作
    reset(draftCandidate.values, { keepDefaultValues: true });
    setDraftCandidate(null);
    pushToast({ tone: "info", title: "已還原草稿", description: "記得按儲存才會寫入商品資料" });
  };

  const discardDraft = () => {
    window.localStorage.removeItem(draftKey);
    setDraftCandidate(null);
    setDraftSavedAt(null);
  };

  const onImageChange = (file: File | undefined) => {
    setImageError("");
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setImageError("只接受圖片檔案（jpg / png / webp 等）");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setImageError("圖片大小不可超過 2 MB（mock 驗證，未真上傳）");
      return;
    }
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(URL.createObjectURL(file));
    setValue("imageName", file.name, { shouldDirty: true });
  };

  const onSubmit = async (values: ProductFormValues) => {
    try {
      const saved = await saveMutation.mutateAsync({
        id: productId ?? "",
        ...values,
        updatedAt: product?.updatedAt ?? new Date().toISOString(),
      });
      suppressDraftRef.current = true;
      window.localStorage.removeItem(draftKey);
      reset(values); // 以儲存內容為新基準，清除 dirty
      pushToast({
        tone: "success",
        title: "商品已儲存",
        description: `${saved.name}（mock API，列表已更新）`,
      });
      router.push("/products");
    } catch (err) {
      // 儲存失敗留在表單，輸入不遺失；草稿也還在
      pushToast({
        tone: "error",
        title: "商品儲存失敗",
        description: err instanceof Error ? err.message : "請稍後再試，表單資料未遺失",
      });
    } finally {
      suppressDraftRef.current = false;
    }
  };

  const onInvalid = () => {
    const first = document.querySelector<HTMLElement>('[aria-invalid="true"]');
    first?.scrollIntoView({ behavior: "smooth", block: "center" });
    first?.focus({ preventScroll: true });
  };

  const scrollToError = (path: string) => {
    const el =
      document.querySelector<HTMLElement>(`[name="${path}"]`) ??
      document.getElementById(`sku-row-${path.split(".")[1] ?? ""}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.focus?.({ preventScroll: true });
  };

  const imageName = useWatch({ control, name: "imageName" });
  const fieldError = (message?: string) =>
    message ? <p className="mt-1 text-xs text-rose-600">{message}</p> : null;
  const inputClass = (hasError: boolean) =>
    cn("w-full", hasError && "border-rose-400 ring-2 ring-rose-500/20");

  return (
    <FormProvider {...form}>
      <form
        // onSubmit 內會讀寫 suppressDraftRef，直接於 render 呼叫 handleSubmit(onSubmit, onInvalid) 會觸發 react-hooks/refs
        onSubmit={(e) => {
          void handleSubmit(onSubmit, onInvalid)(e);
        }}
        noValidate
        className="space-y-5"
        aria-busy={loadingExisting || undefined}
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-bold tracking-tight">
              {isNew ? "新增商品" : "編輯商品"}
            </h1>
            <p className="mt-0.5 text-sm leading-[1.75] text-slate-500">
              規格維度展開 SKU 矩陣；改規格值時既有組合的價格與庫存會保留。資料為合成 mock。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="amber">合成資料 mock</Badge>
            {draftSavedAt && canEdit && (
              <span className="text-xs text-slate-500">
                草稿已自動保存{" "}
                {new Date(draftSavedAt).toLocaleTimeString("zh-TW", { hour12: false })}
              </span>
            )}
            <Link href="/products" className={buttonClassName({ variant: "secondary" })}>
              返回列表
            </Link>
            <Button
              type="submit"
              disabled={loadingExisting || loadFailed || !canEdit || isSubmitting}
              data-testid="save-product"
            >
              {isSubmitting ? "儲存中…" : "儲存商品"}
            </Button>
          </div>
        </div>

        {loadingExisting ? (
          <div className="min-h-[900px] space-y-5">
            <Skeleton className="h-[340px] w-full rounded-xl" />
            <Skeleton className="h-[240px] w-full rounded-xl" />
            <Skeleton className="h-[320px] w-full rounded-xl" />
          </div>
        ) : loadFailed ? (
          <EmptyState
            title="找不到這項商品"
            description={error instanceof Error ? error.message : "商品可能已被移除（mock 資料）。"}
          />
        ) : (
          <>
            {!canEdit && (
              <p
                className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800"
                role="status"
              >
                唯讀模式：可檢視商品與規格矩陣，欄位與操作按鈕已停用。切換為營運角色可編輯。
              </p>
            )}

            {draftCandidate && canEdit && (
              <div
                className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900"
                role="status"
              >
                <span>
                  偵測到未儲存的草稿（
                  {new Date(draftCandidate.savedAt).toLocaleString("zh-TW", { hour12: false })}{" "}
                  自動保存），要還原嗎？
                </span>
                <Button type="button" size="sm" onClick={restoreDraft}>
                  還原草稿
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={discardDraft}>
                  捨棄草稿
                </Button>
              </div>
            )}

            {errorList.length > 0 && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3" role="alert">
                <p className="text-sm font-semibold text-rose-800">
                  表單有 {errorList.length} 處需要修正：
                </p>
                <ul className="mt-1 space-y-0.5">
                  {errorList.map((item) => (
                    <li key={`${item.path}-${item.message}`}>
                      <button
                        type="button"
                        onClick={() => scrollToError(item.path)}
                        className="text-sm text-rose-700 underline decoration-rose-300 underline-offset-2 hover:text-rose-900"
                      >
                        {item.message}（點此定位）
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <fieldset disabled={!canEdit} className="min-w-0 space-y-5">
              <Card title="基本資訊">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label
                      htmlFor="product-name"
                      className="mb-1 block text-xs font-medium text-slate-500"
                    >
                      商品名稱 *
                    </label>
                    <Input
                      id="product-name"
                      placeholder="例如：有機棉素色 T 恤"
                      aria-invalid={Boolean(errors.name)}
                      className={inputClass(Boolean(errors.name))}
                      {...register("name")}
                    />
                    {fieldError(errors.name?.message)}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="product-category"
                        className="mb-1 block text-xs font-medium text-slate-500"
                      >
                        分類 *
                      </label>
                      <Select
                        id="product-category"
                        aria-invalid={Boolean(errors.category)}
                        className={inputClass(Boolean(errors.category))}
                        {...register("category")}
                      >
                        {PRODUCT_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </Select>
                      {fieldError(errors.category?.message)}
                    </div>
                    <div>
                      <label
                        htmlFor="product-brand"
                        className="mb-1 block text-xs font-medium text-slate-500"
                      >
                        品牌
                      </label>
                      <Input
                        id="product-brand"
                        placeholder="品牌名稱"
                        className="w-full"
                        {...register("brand")}
                      />
                      {fieldError(errors.brand?.message)}
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="product-description"
                      className="mb-1 block text-xs font-medium text-slate-500"
                    >
                      商品描述
                    </label>
                    <textarea
                      id="product-description"
                      rows={3}
                      placeholder="商品特色、材質、注意事項…"
                      aria-invalid={Boolean(errors.description)}
                      className={cn(
                        "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800",
                        "placeholder:text-slate-500 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30",
                        errors.description && "border-rose-400 ring-2 ring-rose-500/20",
                      )}
                      {...register("description")}
                    />
                    {fieldError(errors.description?.message)}
                  </div>
                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor="product-status"
                        className="mb-1 block text-xs font-medium text-slate-500"
                      >
                        上下架狀態
                      </label>
                      <Select id="product-status" className="w-full" {...register("status")}>
                        <option value="active">上架中</option>
                        <option value="inactive">已下架</option>
                      </Select>
                    </div>
                    <div>
                      <label
                        htmlFor="product-image"
                        className="mb-1 block text-xs font-medium text-slate-500"
                      >
                        商品圖片（mock：僅本機預覽，不真上傳）
                      </label>
                      <div className="flex flex-wrap items-center gap-3">
                        {imagePreview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={imagePreview}
                            alt="商品圖片預覽"
                            className="h-16 w-16 rounded-lg border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-1 text-center text-[11px] text-slate-500">
                            {imageName || "尚無圖片"}
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <input
                            id="product-image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => onImageChange(e.target.files?.[0])}
                            className="block w-full max-w-full text-sm text-slate-600 file:mr-2 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-[13px] file:font-medium hover:file:bg-slate-50"
                          />
                          <p className="text-xs leading-[1.75] text-slate-500">
                            圖片檔、2 MB 以內；只保存檔名與本機預覽。
                          </p>
                          {imageName && (
                            <p className="text-xs leading-[1.75] text-slate-500">
                              目前檔名：{imageName}
                            </p>
                          )}
                          {imageError && (
                            <p className="text-xs leading-[1.75] text-rose-600" role="alert">
                              {imageError}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>

              <Card title="規格維度">
                <DimensionEditor />
              </Card>

              <Card title="SKU 規格矩陣">
                <SkuMatrixTable />
              </Card>
            </fieldset>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {isDirty && canEdit && (
                <span className="mr-auto text-xs text-amber-600">
                  有未儲存變更（草稿自動保存中）
                </span>
              )}
              <Link href="/products" className={buttonClassName({ variant: "secondary" })}>
                取消
              </Link>
              <Button type="submit" disabled={!canEdit || isSubmitting}>
                {isSubmitting ? "儲存中…" : "儲存商品"}
              </Button>
            </div>
          </>
        )}
      </form>
    </FormProvider>
  );
}
