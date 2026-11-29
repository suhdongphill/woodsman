import { describe, expect, it } from "vitest";
import { changeFromLow52w, type SeriesPoint } from "./series";
import { findIndicator, MACRO_SECTORS } from "./catalog";
import { validateSectors } from "./registry";

/** 시작일부터 하루씩 `n`점 */
const daily = (start: string, values: number[]): SeriesPoint[] => {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  return values.map((value, i) => ({ date: new Date(t0 + i * 86_400_000).toISOString().slice(0, 10), value }));
};

describe("changeFromLow52w — 52주 저점 대비", () => {
  it("창 안의 최저와 그 날짜 · 마지막 값과의 차이", () => {
    const vals = Array.from({ length: 400 }, (_, i) => 3 + Math.abs(i - 300) / 100); // 300번째 날이 바닥(3.00)
    const r = changeFromLow52w(daily("2025-01-01", vals))!;
    expect(r.low).toBeCloseTo(3, 10);
    expect(r.lowDate).toBe(daily("2025-01-01", vals)[300].date);
    expect(r.change).toBeCloseTo(0.99, 10);
  });

  it("⚠ 창(364일) 밖의 더 낮은 값은 쓰지 않는다", () => {
    const vals = [1, ...Array.from({ length: 399 }, () => 4)]; // 첫날만 1 — 1년보다 앞
    const r = changeFromLow52w(daily("2025-01-01", vals))!;
    expect(r.low).toBe(4);
    expect(r.change).toBe(0);
  });

  it("⚠ 이력이 52주를 못 채우면 내지 않는다 — 반년치 최저를 52주 저점이라 부르지 않는다", () => {
    expect(changeFromLow52w(daily("2026-06-01", Array.from({ length: 180 }, () => 2)))).toBeUndefined();
    expect(changeFromLow52w([])).toBeUndefined();
  });

  it("주말이 빠진 일간 계열도 창 시작 근처에서 시작하면 채운 것으로 본다", () => {
    const pts = daily("2025-11-27", Array.from({ length: 368 }, (_, i) => 2 + i / 1000)).filter((_, i) => i >= 3);
    expect(changeFromLow52w(pts)).toBeDefined();
  });
});

describe("카탈로그 게이트 — fromLow52w", () => {
  it("하이일드 등급별 · CCC−BB에 붙어 있고 게이트를 통과한다", () => {
    for (const k of ["hy_bb", "hy_b", "hy_ccc", "hy_ccc_bb"]) {
      expect(findIndicator(k)?.fromLow52w).toBe(true);
      // ⚠ 신용·자금 묶음이어야 공개 화면(/macro/credit)에 그려진다 — 금리 묶음 카드는 /macro/rates 전용 화면에 가려 자리가 없다.
      expect(findIndicator(k)?.group).toBe("credit");
    }
    expect(validateSectors(MACRO_SECTORS)).toEqual([]);
  });

  it("⚠ %p가 아닌 지표에 걸면 거부한다(bp 환산이 100배 어긋난다)", () => {
    const sectors = MACRO_SECTORS.map((s) => ({
      ...s,
      indicators: s.indicators.map((i) => (i.key === "ust10y" ? { ...i, fromLow52w: true } : i)),
    }));
    expect(validateSectors(sectors).join("\n")).toMatch(/ust10y: 52주 저점 대비/);
  });
});
