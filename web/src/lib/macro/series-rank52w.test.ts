import { describe, expect, it } from "vitest";
import { rankIn52w, type SeriesPoint } from "./series";
import { findIndicator, MACRO_SECTORS } from "./catalog";
import { validateSectors } from "./registry";

const daily = (start: string, values: number[]): SeriesPoint[] => {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  return values.map((value, i) => ({ date: new Date(t0 + i * 86_400_000).toISOString().slice(0, 10), value }));
};

describe("rankIn52w — 최근 1년 안의 자리", () => {
  it("지금보다 낮았던 관측의 비율 · 같은 값은 세지 않는다", () => {
    const vals = [...Array(73).fill(3), ...Array(219).fill(1), ...Array(73).fill(2)]; // 365점 · 마지막 2
    const r = rankIn52w(daily("2025-01-01", vals))!;
    expect(r).toMatchObject({ n: 365, atHigh: false, atLow: false });
    expect(r.below).toBeCloseTo(60, 10);
  });

  it("⚠ 창(364일) 밖의 값은 세지 않는다", () => {
    const r = rankIn52w(daily("2025-01-01", [...Array(35).fill(9), ...Array(364).fill(1), 2]))!;
    expect(r).toMatchObject({ n: 365, atHigh: true });
  });

  it("가장 낮을 때 · 1년 내내 한 값이면 없음 · 이력이 1년 미만이면 없음", () => {
    expect(rankIn52w(daily("2025-01-01", [...Array(399).fill(2), 1]))).toMatchObject({ below: 0, atLow: true });
    expect(rankIn52w(daily("2025-01-01", Array(400).fill(2)))).toBeUndefined();
    expect(rankIn52w(daily("2026-06-01", [...Array(180).fill(2), 3]))).toBeUndefined();
    expect(rankIn52w([])).toBeUndefined();
  });
});

describe("카탈로그 — rank52w", () => {
  it("투자적격 스프레드는 신용·자금 묶음에 있어야 공개 화면에 그려진다", () => {
    expect(findIndicator("ig_spread")).toMatchObject({ group: "credit", rank52w: true, fromLow52w: true });
    expect(validateSectors(MACRO_SECTORS)).toEqual([]);
  });

  it("⚠ 일간이 아닌 지표에 걸면 거부한다", () => {
    const sectors = MACRO_SECTORS.map((s) => ({
      ...s,
      indicators: s.indicators.map((i) => (i.key === "sloos_ci" ? { ...i, rank52w: true } : i)),
    }));
    expect(validateSectors(sectors).join("\n")).toMatch(/sloos_ci: 1년 백분위/);
  });
});
