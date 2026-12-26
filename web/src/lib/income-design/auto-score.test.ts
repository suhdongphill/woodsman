/** 자동 채점 v1. ⚠ 가짜 기업이다. */
import { describe, expect, it } from "vitest";
import { autoFlags, autoScoreAll, percentile, trailingYield } from "./auto-score";
import type { AutoMetrics, Company, DartMetrics, ModelParams, Weights } from "./types";

const weights: Weights = { dividend: 20, stability: 15, growth: 15, valuation: 15, valueUp: 15, liquidityGovernance: 10, flow: 10 };
const params = { penaltyCap: 4, pJointSelling: 3, pForeignSellInstAbsorb: 1, pInsiderSale: 2, pNextQuarterLoss: 2, pDividendCut: 3 } as unknown as ModelParams;
const auto = (o: Partial<AutoMetrics>): AutoMetrics => ({
  price: null, priceAsOf: null, marketCapEok: null, tradingValueEok: null, per: null, fper: null, pbr: null,
  dividendYieldTrailing: null, dpsTrailing: null, epsGrowthNext: null, flow20: null, errors: [], ...o,
});
const dart = (o: Partial<DartMetrics>): DartMetrics => ({
  dividend: null, finance: null, lastQuarter: null, majorHolder: null, buyback: null, disclosures: null, insider90d: null, errors: [], ...o,
});
const co = (name: string, a: Partial<AutoMetrics> | null, d: Partial<DartMetrics> | null = null, sector = "대형 일반지주") =>
  ({ name, sector, auto: a && auto(a), dart: d && dart(d) }) as unknown as Company;
const div = (dps: Record<string, number>, fy: number, cutYears: number[], noCutStreak: number): DartMetrics["dividend"] => ({
  fy, dps, faceAdjustedYears: null, payoutRatio: null, yieldDart: null, cutYears, noCutStreak,
});
const fin = (debtRatio: number): DartMetrics["finance"] => ({ fy: 2025, basis: "연결", debtRatio, roe: null, niToOp: null, netIncome: null, opIncome: null });
const run = (cs: Company[]) => autoScoreAll(cs, { weights, params });

describe("percentile", () => {
  it("끝은 0·100, 동점은 가운데, 비교 대상이 없으면 null", () => {
    expect([1, 2, 3].map((v) => percentile(v, [1, 2, 3]))).toEqual([0, 50, 100]);
    expect(percentile(5, [5, 5, 5])).toBe(50);
    expect(percentile(5, [5])).toBeNull();
  });
});

describe("autoScoreAll", () => {
  it("결측은 분모에서 빠지고 반영률이 말한다", () => {
    const r = run([co("가", { pbr: 0.3, dividendYieldTrailing: 0.04 }), co("나", { pbr: 0.9, dividendYieldTrailing: 0.02 }), co("다", null)]);
    expect(r.get("가")).toMatchObject({ weighted: 100, final: 100, rank: 1 });
    expect(r.get("가")!.coverage).toBeCloseTo(0.175); // 배당 20·저평가 15 — 각각 두 부분의 하나
    expect(r.get("나")).toMatchObject({ weighted: 0, rank: 2 });
    expect(r.get("다")).toMatchObject({ weighted: null, final: null, rank: null, coverage: 0 });
  });
  it("최근 배당이 없으면 점수가 높아도 순위 밖이고, 남은 종목의 순위를 밀지 않는다", () => {
    const r = run([co("무배당", { pbr: 0.1 }), co("가", { pbr: 0.5, dividendYieldTrailing: 0.03 })]);
    expect(r.get("무배당")).toMatchObject({ final: 100, rank: null, unranked: "최근 현금배당이 확인되지 않음" });
    expect(r.get("가")).toMatchObject({ rank: 1, unranked: null });
  });
  it("음수 추정PER은 가장 싼 것이 아니라 가장 불리하다", () => {
    const r = run([co("적자", { fper: -5 }), co("비쌈", { fper: 40 }), co("쌈", { fper: 4 })]);
    expect(["적자", "비쌈", "쌈"].map((n) => r.get(n)!.items.valuation.score)).toEqual([0, 50, 100]);
  });
  it("금융지주 부채비율은 점수에도 비교군에도 넣지 않는다", () => {
    const r = run([co("은행", {}, { finance: fin(12) }, "금융지주"), co("가", {}, { finance: fin(0.5) }), co("나", {}, { finance: fin(1.5) })]);
    expect(r.get("은행")!.items.stability.score).toBeNull();
    expect(r.get("가")!.items.stability.score).toBe(100);
    expect(r.get("나")!.items.stability.score).toBe(0);
  });
  it("무감액은 볼 수 있는 해에 대한 비율 · 배당 이력이 없으면 결측", () => {
    const r = run([
      co("가", {}, { dividend: div({ "2023": 1, "2024": 2, "2025": 1 }, 2025, [2025], 0) }),
      co("나", {}, { dividend: div({ "2023": 1, "2024": 1, "2025": 1 }, 2025, [], 2) }),
      co("다", {}, { dividend: div({}, 2025, [], 0) }),
    ]);
    expect(["가", "나", "다"].map((n) => r.get(n)!.items.dividend.score)).toEqual([0, 100, null]);
  });
  it("유동성은 20일 평균으로 · 하루치와 섞지 않는다 · 옛 실행만 하루치", () => {
    const tv = (avgEok: number) => ({ avgEok, from: "2026-11-27", to: "2026-12-24" });
    const r = run([co("가", { tradingValueEok: 1, tradingValue20: tv(90) }), co("나", { tradingValueEok: 50, tradingValue20: tv(10) }), co("다", { tradingValueEok: 999 })]);
    expect(["가", "나", "다"].map((n) => r.get(n)!.items.liquidityGovernance.score)).toEqual([100, 0, null]);
    expect(r.get("가")!.items.liquidityGovernance.parts[0].label).toBe("거래대금(20일 평균)");
    const old = run([co("가", { tradingValueEok: 1 }), co("나", { tradingValueEok: 50 })]);
    expect(old.get("나")!.items.liquidityGovernance).toMatchObject({ score: 100, parts: [{ label: "거래대금(하루치)" }] });
  });
  it("환원 공시는 셋 중 확인된 비율 · 감점은 상한까지", () => {
    const c = co("가", { flow20: { foreignM: -1, instM: -1, from: null, to: null } }, {
      buyback: { count: 1, amountEok: 10, items: [] },
      disclosures: { cancel: [], valueUp: ["20260101"], dividendDecision: [], disposal: [] },
      lastQuarter: { fy: 2026, q: 3, netIncome: -1, loss: true },
    });
    const s = run([c]).get("가")!;
    expect(s.items.valueUp.score).toBeCloseTo(200 / 3);
    expect(s.penalty).toBe(4);
    expect(s.final).toBeCloseTo(200 / 3 - 4);
  });
});

describe("autoFlags · trailingYield", () => {
  it("배당 축소 감점은 최근 사업연도에 줄였을 때만 · 자료가 없으면 감점 없음", () => {
    expect(autoFlags(co("가", null, { dividend: div({ "2024": 2, "2025": 1 }, 2025, [2025], 0) }), params).map((f) => f.key)).toEqual(["dividendCut"]);
    expect(autoFlags(co("나", null, { dividend: div({ "2023": 2, "2024": 1, "2025": 1 }, 2025, [2024], 1) }), params)).toEqual([]);
    expect(autoFlags(co("다", null), params)).toEqual([]);
  });
  it("수익률이 비면 DART DPS ÷ 현재가 · 최근 연도 DPS가 없으면 결측", () => {
    expect(trailingYield(co("가", { price: 1000 }, { dividend: div({ "2025": 50 }, 2025, [], 0) }))).toBeCloseTo(0.05);
    expect(trailingYield(co("나", { price: 1000 }, { dividend: div({ "2024": 50 }, 2025, [], 0) }))).toBeNull();
  });
});
