import { describe, expect, it } from "vitest";
import {
  createDefaultGuideState,
  DEMO_GUIDE_STEPS,
  DEMO_GUIDE_VERSION,
  normalizeGuideState,
} from "@/lib/demo-guide";

describe("DEMO_GUIDE_STEPS", () => {
  it("包含 9 個步驟且所有步驟 id 皆不重複", () => {
    expect(DEMO_GUIDE_STEPS).toHaveLength(9);
    const ids = DEMO_GUIDE_STEPS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("normalizeGuideState", () => {
  const defaultState = createDefaultGuideState();

  it("正常物件與正常 JSON 字串皆保留原值", () => {
    const valid = {
      version: DEMO_GUIDE_VERSION,
      dismissed: true,
      done: ["realtime-order", "rbac-role-switch"],
    };
    expect(normalizeGuideState(valid)).toEqual(valid);
    expect(normalizeGuideState(JSON.stringify(valid))).toEqual(valid);
  });

  it("非 JSON 字串回傳預設值且不 throw", () => {
    expect(normalizeGuideState("{oops")).toEqual(defaultState);
    expect(normalizeGuideState("")).toEqual(defaultState);
    expect(normalizeGuideState("not-json")).toEqual(defaultState);
  });

  it("null、undefined 與原始型別回傳預設值", () => {
    expect(normalizeGuideState(null)).toEqual(defaultState);
    expect(normalizeGuideState(undefined)).toEqual(defaultState);
    expect(normalizeGuideState(123)).toEqual(defaultState);
    expect(normalizeGuideState(true)).toEqual(defaultState);
    expect(normalizeGuideState("null")).toEqual(defaultState);
  });

  it("陣列輸入回傳預設值", () => {
    expect(normalizeGuideState([])).toEqual(defaultState);
    expect(normalizeGuideState(["realtime-order"])).toEqual(defaultState);
    expect(normalizeGuideState('["realtime-order"]')).toEqual(defaultState);
  });

  it("版本不符或缺 version 時重置為預設值", () => {
    expect(normalizeGuideState({ version: 2, dismissed: true, done: ["realtime-order"] })).toEqual(
      defaultState,
    );
    expect(
      normalizeGuideState({ version: "1", dismissed: true, done: ["realtime-order"] }),
    ).toEqual(defaultState);
    expect(normalizeGuideState({ dismissed: true, done: ["realtime-order"] })).toEqual(
      defaultState,
    );
  });

  it("done 非陣列時修正為空陣列並保留其他合法欄位", () => {
    expect(normalizeGuideState({ version: 1, dismissed: true, done: "x" })).toEqual({
      version: 1,
      dismissed: true,
      done: [],
    });
    expect(normalizeGuideState('{"version":1,"done":"x"}')).toEqual({
      version: 1,
      dismissed: false,
      done: [],
    });
  });

  it("done 含未知 id 或非字串元素時過濾掉", () => {
    expect(
      normalizeGuideState({
        version: 1,
        dismissed: false,
        done: ["realtime-order", "unknown-step", 42, null, "wms-picking"],
      }),
    ).toEqual({
      version: 1,
      dismissed: false,
      done: ["realtime-order", "wms-picking"],
    });
  });

  it("done 含重複 id 時去重並維持原順序", () => {
    expect(
      normalizeGuideState({
        version: 1,
        dismissed: true,
        done: ["wms-picking", "realtime-order", "wms-picking", "realtime-order"],
      }),
    ).toEqual({
      version: 1,
      dismissed: true,
      done: ["wms-picking", "realtime-order"],
    });
  });

  it("dismissed 非布林時修正為 false 並保留合法 done", () => {
    expect(
      normalizeGuideState({
        version: 1,
        dismissed: "yes",
        done: ["realtime-order"],
      }),
    ).toEqual({
      version: 1,
      dismissed: false,
      done: ["realtime-order"],
    });
    expect(
      normalizeGuideState({
        version: 1,
        dismissed: 1,
        done: ["design-system"],
      }),
    ).toEqual({
      version: 1,
      dismissed: false,
      done: ["design-system"],
    });
  });
});
