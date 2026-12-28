import { describe, expect, it } from "vitest";
import { findIndicator, MACRO_SECTORS } from "./catalog";
import { validateSectors } from "./registry";
import { topDays52w, type SeriesPoint } from "./series";

const daily = (start: string, values: number[]): SeriesPoint[] => {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  return values.map((value, i) => ({ date: new Date(t0 + i * 86_400_000).toISOString().slice(0, 10), value }));
};

describe("topDays52w — 최근 1년 가장 컸던 날", () => {
  it("큰 순서 셋 · 같은 값이면 먼저 온 날 · 입력 순서를 바꾸지 않는다", () => {
    const vals = Array(365).fill(0.001);
    vals[10] = 5;
    vals[20] = 9;
    vals[30] = 5;
    vals[40] = 4;
    const points = daily("2025-01-01", vals);
    const before = [...points];
    expect(topDays52w(points)).toEqual([points[20], points[10], points[30]]);
    expect(points).toEqual(before);
  });

  it("⚠ 창(364일) 밖의 큰 날은 넣지 않는다", () => {
    expect(topDays52w(daily("2025-01-01", [...Array(35).fill(99), ...Array(364).fill(0), 2]))).toEqual([
      { date: "2026-02-04", value: 2 },
    ]);
  });

  it("모두 0이거나 이력이 1년 미만이면 없다", () => {
    expect(topDays52w(daily("2025-01-01", Array(400).fill(0)))).toBeUndefined();
    expect(topDays52w(daily("2026-06-01", Array(180).fill(3)))).toBeUndefined();
    expect(topDays52w([])).toBeUndefined();
  });
});

describe("카탈로그 — 상설 레포", () => {
  it("⚠ 국채 담보분(RPONTSYD)이 아니라 전체(RPONTTLD)를 쓴다 · 경보는 없다", () => {
    const srf = findIndicator("srf_usage")!;
    expect(srf).toMatchObject({ group: "liquidity", sourceId: "RPONTTLD", transform: "levelK", topDays52w: true });
    expect(srf.signal).toBeUndefined();
    expect(validateSectors(MACRO_SECTORS)).toEqual([]);
  });

  it("⚠ 일간이 아닌 지표에 걸면 거부한다", () => {
    const sectors = MACRO_SECTORS.map((s) => ({
      ...s,
      indicators: s.indicators.map((i) => (i.key === "sloos_ci" ? { ...i, topDays52w: true } : i)),
    }));
    expect(validateSectors(sectors).join("\n")).toMatch(/sloos_ci: 최근 1년 큰 날/);
  });
});
