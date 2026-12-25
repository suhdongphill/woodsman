/** 약점 — 사실 조건만. ⚠ 가짜 기업이다. */
import { describe, expect, it } from "vitest";
import type { Company, DartMetrics } from "./types";
import type { AutoScore } from "./auto-score";
import { lowItems, uncheckedConditions, weaknesses } from "./weakness";

const base = { name: "가", sector: "금융지주" } as unknown as Company;
const dart = (over: Partial<DartMetrics>): DartMetrics => ({
  dividend: null, finance: null, lastQuarter: null, majorHolder: null, buyback: null, disclosures: null, insider90d: null, errors: [],
  ...over,
});

describe("weaknesses", () => {
  it("자료가 없으면 약점이 아니라 아무것도 내지 않는다(모름)", () => {
    expect(weaknesses(base)).toEqual([]);
    expect(weaknesses({ ...base, dart: dart({}) })).toEqual([]);
  });
  it("배당 축소 · 배당성향 100% 초과 · 직전 분기 손실 · 연간 손실", () => {
    const c = {
      ...base,
      dart: dart({
        dividend: { fy: 2025, dps: { "2023": 500, "2024": 400, "2025": 450 }, faceAdjustedYears: null, payoutRatio: 1.2, yieldDart: 0.04, cutYears: [2024], noCutStreak: 1 },
        lastQuarter: { fy: 2026, q: 3, netIncome: -5e9, loss: true },
        finance: { fy: 2025, basis: "연결", debtRatio: 1, roe: -0.01, niToOp: null, netIncome: -1e10, opIncome: 1e9 },
      }),
    };
    expect(weaknesses(c).map((w) => w.key)).toEqual(["dividendCut", "payoutOver100", "quarterLoss", "annualLoss"]);
    expect(weaknesses(c)[0].detail).toBe("2024년 500→400원");
  });
  it("내부자 순매도 · 자기주식 처분 · 동반 순매도", () => {
    const c = {
      ...base,
      dart: dart({
        insider90d: { netShares: -1000, sellReports: 2, buyReports: 1 },
        disclosures: { cancel: [], valueUp: [], dividendDecision: [], disposal: ["20261101"] },
      }),
      auto: { flow20: { foreignM: -100, instM: -100, from: null, to: null } } as unknown as Company["auto"],
    };
    expect(weaknesses(c).map((w) => w.key)).toEqual(["insiderSell", "treasuryDisposal", "jointSelling"]);
    expect(weaknesses(c)[1].detail).toBe("2026-11-01");
    expect(weaknesses(c)[2].detail).toBe("외국인 -1억 · 기관 -1억");
  });
  it("차년 이익 감소 전망은 부호만 본다 · 근거마다 출처가 있다", () => {
    const eps = (v: number) => ({ ...base, auto: { epsGrowthNext: v } as unknown as Company["auto"] });
    expect(weaknesses(eps(0))).toEqual([]);
    const w = weaknesses(eps(-0.05));
    expect(w.map((x) => x.key)).toEqual(["epsDown"]);
    expect(w[0].source).toContain("추정");
  });
  it("자료가 없으면 확인하지 못한 조건으로 말한다", () => {
    expect(uncheckedConditions(base)).toContain("배당 감액");
    const c = { ...base, sector: "산업재", auto: { epsGrowthNext: 0.1, flow20: { foreignM: 0, instM: 0, from: null, to: null } } } as unknown as Company;
    expect(uncheckedConditions(c)).not.toContain("외국인·기관 수급");
    expect(uncheckedConditions(c)).not.toContain("차년 이익 전망");
  });
  it("금융지주 건전성 — 없는 항목만 말하고, 비은행 지주에는 은행 지표를 묻지 않는다", () => {
    const bank = { kind: "bank", capital: 0.1599, capitalPrev: 0.1594, cet1: null, cet1Prev: null, npl: 0.0078, nplPrev: 0.0074, provisional: false, reportPeriod: "2026.09" } as const;
    const of = (b: DartMetrics["bank"]) => uncheckedConditions({ ...base, dart: dart({ bank: b }) });
    expect(of(null)).toEqual(expect.arrayContaining(["자본비율", "보통주자본비율(그룹)", "부실채권 비율(그룹)"]));
    expect(of(bank)).toContain("보통주자본비율(그룹)");
    expect(of(bank)).not.toContain("부실채권 비율(그룹)");
    expect(of(bank)).not.toContain("자본비율");
    const non = of({ ...bank, kind: "nonbank", capital: 1.3913, npl: null });
    expect(non.filter((x) => /자본비율|부실채권/.test(x))).toEqual([]);
  });
  it("낮은 항목 — 50 미만만 낮은 순으로, 결측은 뺀다", () => {
    const it = (score: number | null) => ({ score, parts: [] });
    const a = {
      items: { dividend: it(80), stability: it(null), growth: it(30), valuation: it(10), valueUp: it(50), liquidityGovernance: it(49), flow: it(5) },
    } as unknown as AutoScore;
    expect(lowItems(a).map((x) => x.key)).toEqual(["flow", "valuation", "growth"]);
  });
  it("반올림해 0이 되는 순매도는 「-0억」으로 쓰지 않는다", () => {
    const c = { ...base, auto: { flow20: { foreignM: -900, instM: -20, from: "2026-11-27", to: "2026-12-24" } } as unknown as Company["auto"] };
    expect(weaknesses(c)[0].detail).toBe("외국인 -9억 · 기관 −0.5억 이내");
  });
  it("한쪽만 순매도면 동반 순매도가 아니다", () => {
    const c = { ...base, auto: { flow20: { foreignM: -100, instM: 200, from: null, to: null } } as unknown as Company["auto"] };
    expect(weaknesses(c)).toEqual([]);
  });
});
