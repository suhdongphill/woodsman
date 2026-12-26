import { describe, expect, it } from "vitest";
import { findIndicator, MACRO_SECTORS } from "./catalog";
import { validateSectors } from "./registry";
import { balanceTrend, type SeriesPoint } from "./series";

const daily = (values: number[]): SeriesPoint[] =>
  values.map((value, i) => ({ date: new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10), value }));

describe("balanceTrend — 잔액 변화와 최고치 대비", () => {
  it("정확히 7·30·365일 전과 견주고, 최고치는 이력 전체에서 찾는다", () => {
    const v = Array.from({ length: 401 }, () => 100);
    v[200] = 200; // 최고치
    v[35] = 80; // 365일 전
    v[370] = 125; // 30일 전
    const r = balanceTrend(daily(v))!;
    expect(r.d7).toBeCloseTo(0);
    expect(r.d30).toBeCloseTo(-20);
    expect(r.d365).toBeCloseTo(25);
    expect(r).toMatchObject({ peak: 200, peakDate: daily(v)[200].date });
    expect(r.fromPeak).toBeCloseTo(-50);
  });
  it("⚠ 그날 값이 없으면 이웃 날로 대신하지 않는다 · 이력이 짧으면 그 칸이 없다", () => {
    const pts = daily(Array.from({ length: 20 }, (_, i) => 100 + i));
    const r = balanceTrend(pts.filter((_, i) => i !== 12))!;
    expect(r).toMatchObject({ d7: undefined, d30: undefined, d365: undefined, peakDate: pts[19].date, fromPeak: 0 });
    expect(balanceTrend([])).toBeUndefined();
  });
  it("카탈로그 — 스테이블코인에 붙어 있고, 비율 지표에 걸면 거부한다", () => {
    expect(findIndicator("stablecoin_usd")?.balanceTrend).toBe(true);
    expect(validateSectors(MACRO_SECTORS)).toEqual([]);
    const bad = MACRO_SECTORS.map((s) => ({ ...s, indicators: s.indicators.map((i) => (i.key === "ust10y" ? { ...i, balanceTrend: true } : i)) }));
    expect(validateSectors(bad).join("\n")).toMatch(/ust10y: 잔액 변화/);
  });
});
