/** 약점 — 사실 조건만. ⚠ 가짜 기업이다. */
import { describe, expect, it } from "vitest";
import type { Company, DartMetrics } from "./types";
import { weaknesses } from "./weakness";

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
      auto: { flow20: { foreignM: -100, instM: -50, from: null, to: null } } as unknown as Company["auto"],
    };
    expect(weaknesses(c).map((w) => w.key)).toEqual(["insiderSell", "treasuryDisposal", "jointSelling"]);
  });
  it("한쪽만 순매도면 동반 순매도가 아니다", () => {
    const c = { ...base, auto: { flow20: { foreignM: -100, instM: 200, from: null, to: null } } as unknown as Company["auto"] };
    expect(weaknesses(c)).toEqual([]);
  });
});
