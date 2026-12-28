/** 자동 점수와 엑셀 점수가 다른 까닭. ⚠ 가짜 기업이다. */
import { describe, expect, it } from "vitest";
import { sortValue } from "./explore";
import type { ScoredCompany } from "./score";
import { mainReasons, scoreGaps } from "./score-gap";
import { SCORE_KEYS, type ScoreKey, type Weights } from "./types";

const W: Weights = { dividend: 20, stability: 15, growth: 15, valuation: 15, valueUp: 15, liquidityGovernance: 10, flow: 10 };
type Items = Partial<Record<ScoreKey, number | null>>;

/** 빠진 항목은 자동·엑셀 모두 50 */
function co(name: string, o: { auto?: Items; hand?: Items; rank: number; autoRank: number | null; penalty?: number; autoPenalty?: number }) {
  const a = Object.fromEntries(SCORE_KEYS.map((k) => [k, o.auto && k in o.auto ? o.auto[k]! : 50])) as Record<ScoreKey, number | null>;
  const h = Object.fromEntries(SCORE_KEYS.map((k) => [k, o.hand?.[k] ?? 50])) as Record<ScoreKey, number>;
  const seen = SCORE_KEYS.filter((k) => a[k] !== null);
  const weighted = seen.reduce((t, k) => t + W[k] * a[k]!, 0) / seen.reduce((t, k) => t + W[k], 0);
  const penalty = o.penalty ?? 0;
  const autoPenalty = o.autoPenalty ?? 0;
  return {
    company: { name, dividendYield: null, auto: null },
    scores: h,
    flowScoreImputed: false,
    penalty,
    flags: penalty ? [{ key: "x", label: "전망 하향", points: penalty }] : [],
    final: SCORE_KEYS.reduce((t, k) => t + W[k] * h[k], 0) / 100 - penalty,
    rank: o.rank,
    auto: {
      items: Object.fromEntries(SCORE_KEYS.map((k) => [k, { score: a[k], parts: [] }])),
      weighted, penalty: autoPenalty, flags: [], final: weighted - autoPenalty, rank: o.autoRank,
    },
  } as unknown as ScoredCompany;
}

const rows = [
  co("가", { auto: { growth: 10, valuation: 40 }, hand: { growth: 90 }, rank: 1, autoRank: 3 }),
  co("나", { auto: { stability: null, dividend: 90 }, hand: { stability: 80 }, rank: 2, autoRank: 1, autoPenalty: 2 }),
  co("다", { hand: { flow: 60 }, rank: 3, autoRank: 2, penalty: 5 }),
  co("순위 밖", { rank: 4, autoRank: null }),
];

describe("scoreGaps", () => {
  const { gaps, meanGap } = scoreGaps(rows, W);

  it("⭐ 까닭의 몫을 더하면 실제 점수 차와 같다(결측 항목·감점 포함)", () => {
    for (const s of rows.slice(0, 3)) {
      expect(gaps.get(s.company.name)!.total + meanGap!, s.company.name).toBeCloseTo(s.auto!.final! - s.final, 10);
    }
  });

  it("몫은 후보군 평균을 뺀 값이라 종목을 다 더하면 0이다", () => {
    expect([...gaps.values()].reduce((t, g) => t + g.total, 0)).toBeCloseTo(0, 10);
  });

  it("순위 밖 종목은 견주지 않는다 · 견줄 종목이 없으면 평균도 없다", () => {
    expect(gaps.has("순위 밖")).toBe(false);
    expect(scoreGaps([rows[3]], W)).toMatchObject({ meanGap: null });
  });

  it("비고는 순위 차와 같은 쪽 까닭만, 큰 것부터", () => {
    const g = gaps.get("가")!;
    expect(g.rank).toBe(-2);
    const why = mainReasons(g);
    expect(why[0].key).toBe("growth");
    expect(why.every((r) => r.points < 0)).toBe(true);
    expect(gaps.get("나")!.reasons.find((r) => r.key === "stability")!.text).toBe("자동은 자료가 없어 뺌 · 엑셀 80");
    expect(gaps.get("다")!.reasons.find((r) => r.key === "penalty")!.text).toBe("자동 없음 · 엑셀 −5.0(전망 하향)");
  });

  it("⚠ 순위가 같거나 점수 차와 방향이 다르면 까닭을 지어내지 않는다", () => {
    const g = gaps.get("가")!;
    expect(mainReasons({ ...g, rank: 0 })).toEqual([]);
    expect(mainReasons({ ...g, rank: 2 })).toEqual([]);
  });
});

describe("정렬", () => {
  it("「모두 높은 순위」는 두 순위 중 나쁜 쪽으로 줄 세운다 · 순위 밖은 null", () => {
    expect(rows.map((s) => sortValue(s, "bothHigh"))).toEqual([-3, -2, -3, null]);
  });
});
