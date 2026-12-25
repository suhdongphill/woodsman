import { describe, expect, it } from "vitest";
import { MACRO_INDICATORS } from "./catalog";
import { MAX_DATES_SQL, SERIES_META_SQL, recentPointsSql } from "./recent-sql";
import { BASE_POINTS, pointsNeededBySeries } from "./window";

describe("recentPointsSql", () => {
  const marks = (s: string) => (s.match(/\?/g) ?? []).length;

  it("자리표시 수와 값 수가 같다 · 더 필요한 계열이 없어도 깨지지 않는다", () => {
    for (const need of [new Map<string, number>(), new Map([["a", 56], ["b", 22], ["c", 56], ["d", 3]])]) {
      const { sql, params } = recentPointsSql(need);
      expect(marks(sql)).toBe(params.length);
    }
    expect(recentPointsSql(new Map()).params).toEqual([BASE_POINTS - 1]);
  });

  it("더 필요한 계열은 자기 묶음에서만 읽고 기본 묶음에서는 뺀다", () => {
    const { params } = recentPointsSql(new Map([["a", 56], ["b", 22]]));
    expect(params).toEqual([55, "a", 21, "b", BASE_POINTS - 1, "a", "b"]);
  });

  it("실제 카탈로그로도 D1 바인딩 한도(100개) 안이다", () => {
    expect(recentPointsSql(pointsNeededBySeries(MACRO_INDICATORS)).params.length).toBeLessThanOrEqual(100);
  });
  it("표 전체에 번호를 매기는 모양으로 돌아가지 않는다", () => {
    for (const sql of [recentPointsSql(new Map()).sql, MAX_DATES_SQL, SERIES_META_SQL]) expect(sql).not.toMatch(/ROW_NUMBER|GROUP BY/);
  });
});
