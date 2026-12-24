/**
 * 배당주 인컴 설계 계산 로직.
 * ⚠ 실제 58개 데이터는 공개 저장소에 두지 않는다 — 여기 숫자는 **가짜 기업**이다.
 *   엑셀과 같은 결과인지는 실제 데이터로 `npx tsx scripts/income-design/verify.ts`가 따로 대조한다.
 */
import { describe, expect, it } from "vitest";
import type { Company, ModelParams, Weights } from "./types";
import {
  NEUTRAL_FLOW_SCORE,
  flowVerdict,
  isCancelOnlySmallBuy,
  redFlagPenalty,
  redFlags,
  scoreAll,
  verdictOf,
  weightedScore,
} from "./score";
import { bucketOf, incomeFromPortfolio, normalizeWeights, ruleWarnings, summarizePortfolio } from "./portfolio";
import { approxTotalReturn, crossoverYear, cumulativeDividendPer100, realYieldOnCost, yieldOnCost } from "./growth";
import { validateModel } from "./validate";

const W: Weights = { dividend: 20, stability: 15, growth: 15, valuation: 15, valueUp: 15, liquidityGovernance: 10, flow: 10 };
const P: ModelParams = {
  cashYieldHurdle: 0.05, penaltyCap: 12,
  pJointSelling: 3, pForeignSellInstAbsorb: 1, pInsiderSale: 2, pInsiderSaleClear: 1, pNextQuarterLoss: 2, pOutlookDown: 2,
  pDependence70: 3, pDependence50: 1.5, pNavDirectHit: 2, pOneOff: 2, pCancelOnlySmallBuy: 1, pDividendCut: 3,
  coreMin: 75, passMin: 65, cautionMin: 50, stabilityExclude: 30, liquidityExclude: 25,
  finMin: 35, finMax: 45, singleMax: 20, largeMin: 20, largeMax: 30, consumerMin: 15, consumerMax: 25,
  industrialMin: 0, industrialMax: 15, minCount: 7, maxCount: 10, rebalanceSingle: 25, rebalanceFin: 50,
  totalReturnTarget: 5, weightedPenaltyWarn: 2,
};

const blankRisk: Company["risk"] = {
  foreign5d: null, foreign20d: null, inst5d: null, inst20d: null, foreignOwnership: null, foreignOwnershipChg20d: null,
  buybackType: "없음·미확인", newBuybackEok: null, buybackShareRatio: null, buybackStart: null, buybackEnd: null,
  buybackProgress: null, cancelStatus: null, remainingPromiseEok: null, insiderSale: null, insiderSaleNote: null,
  earningsSurprise: null, earningsNote: null, nextQuarterLoss: null, outlook2027: null, keySubsidiary: null,
  subsidiaryDependence: null, navSensitivity: null, navDirectHit: null, oneOffProfit: null, macroSensitivity: null,
  dividendCut: null, flowScore: 60, riskAsOf: null, riskSourceUrl: null, reliability: "보통",
};

function co(name: string, over: Partial<Company> = {}, risk: Partial<Company["risk"]> = {}): Company {
  return {
    name, stockCode: null, sector: "금융지주", coreBusiness: null, marketCapEok: null, growth2027: null, dps: null,
    dividendYield: 0.05, totalShareholderYield: null, pbr: null, navDiscount: null, roe: null, stabilityNote: null,
    valueUpNote: null, riskNote: null, sourceUrl: null, asOfNote: null,
    scores: { dividend: 80, stability: 80, growth: 80, valuation: 80, valueUp: 80, liquidityGovernance: 80 },
    ...over,
    risk: { ...blankRisk, ...risk },
  };
}

describe("가중점수", () => {
  it("가중치 합계 100 · 모든 항목 80점이면 80", () => {
    expect(weightedScore({ dividend: 80, stability: 80, growth: 80, valuation: 80, valueUp: 80, liquidityGovernance: 80, flow: 80 }, W)).toBeCloseTo(80);
  });
  it("엑셀 우리금융지주 한 줄을 재현한다(80·90·75·85·85·90·70 → 82.25)", () => {
    expect(weightedScore({ dividend: 80, stability: 90, growth: 75, valuation: 85, valueUp: 85, liquidityGovernance: 90, flow: 70 }, W)).toBeCloseTo(82.25, 10);
  });
  it("합계가 100이 아니면 정규화 여부로 값이 갈린다", () => {
    const w2 = { ...W, dividend: 30 }; // 합 110
    const s = { dividend: 100, stability: 50, growth: 50, valuation: 50, valueUp: 50, liquidityGovernance: 50, flow: 50 };
    expect(weightedScore(s, w2, true)).toBeCloseTo((3000 + 4000) / 110);
    expect(weightedScore(s, w2, false)).toBeCloseTo(70);
  });
  it("가중치 합계 0이면 null", () => {
    const z = Object.fromEntries(Object.keys(W).map((k) => [k, 0])) as Weights;
    expect(weightedScore({ ...W }, z)).toBeNull();
  });
});

describe("수급 판정", () => {
  it("동반 순매도 · 기관 흡수 · 일부 흡수 · 순매수", () => {
    expect(flowVerdict(-10, -5)).toBe("동반 순매도");
    expect(flowVerdict(-25, 125)).toBe("외국인 매도·기관 흡수");
    expect(flowVerdict(-25, 10)).toBe("외국인 매도·기관 일부 흡수");
    expect(flowVerdict(5, -100)).toBe("외국인 순매수/중립");
  });
  it("⚠ 한쪽이라도 미확인이면 0으로 읽지 않고 미확인·중립", () => {
    expect(flowVerdict(null, 50)).toBe("미확인·중립");
    expect(flowVerdict(-10, null)).toBe("미확인·중립");
  });
});

describe("레드플래그", () => {
  it("미스토형 — 여러 플래그가 겹치면 상한 12점에서 멈춘다", () => {
    const c = co("미스토형", { sector: "소비재·식품·패션", marketCapEok: 15600 }, {
      foreign20d: -25, inst20d: 125, insiderSale: "매도-사유명확·지분유지", nextQuarterLoss: "예",
      subsidiaryDependence: 0.89, navDirectHit: "예", oneOffProfit: "예", buybackType: "둘 다",
      newBuybackEok: 100, buybackShareRatio: 0.0063,
    });
    const f = redFlags(c, P);
    expect(f.map((x) => x.points).reduce((a, b) => a + b)).toBe(1 + 1 + 2 + 3 + 2 + 2 + 1); // 12
    expect(redFlagPenalty(f, P.penaltyCap)).toBe(12);
    expect(redFlagPenalty([...f, { key: "x", label: "x", points: 3 }], P.penaltyCap)).toBe(12);
  });
  it("의존도 경계 — 70% 이상 3점, 50~70% 1.5점, 미확인은 0", () => {
    expect(redFlags(co("a", {}, { subsidiaryDependence: 0.7 }), P)[0].points).toBe(3);
    expect(redFlags(co("b", {}, { subsidiaryDependence: 0.5 }), P)[0].points).toBe(1.5);
    expect(redFlags(co("c", {}, { subsidiaryDependence: 0.49 }), P)).toHaveLength(0);
    expect(redFlags(co("d", {}, { subsidiaryDependence: null }), P)).toHaveLength(0);
  });
  it("최대주주 매도 — 일반 2점, 사유 명확 1점", () => {
    expect(redFlags(co("a", {}, { insiderSale: "매도-일반" }), P)[0].points).toBe(2);
    expect(redFlags(co("b", {}, { insiderSale: "매도-사유명확·지분유지" }), P)[0].points).toBe(1);
  });
  it("배당 축소 3점 · 전망 하향 2점 · 「미확인」 문자열은 감점하지 않는다", () => {
    expect(redFlagPenalty(redFlags(co("a", {}, { dividendCut: "예", outlook2027: "하향" }), P), 12)).toBe(5);
    expect(redFlags(co("b", {}, { dividendCut: "미확인", outlook2027: "미확인", navDirectHit: "미확인" }), P)).toHaveLength(0);
  });
});

describe("자사주 — 보유분 소각 중심 감점", () => {
  it("보유 자사주 소각만, 신규 매입 없음 → 감점", () => {
    expect(isCancelOnlySmallBuy(co("a", {}, { buybackType: "보유 자사주 소각", buybackShareRatio: 0.01 }))).toBe(true);
  });
  it("소각 비율 2% 이상이면 주당가치 효과를 인정해 감점하지 않는다", () => {
    expect(isCancelOnlySmallBuy(co("a", {}, { buybackType: "보유 자사주 소각", buybackShareRatio: 0.0653 }))).toBe(false);
  });
  it("병행이어도 신규 매입이 시총 1% 미만이면 감점, 1% 이상이면 아니다", () => {
    expect(isCancelOnlySmallBuy(co("a", { marketCapEok: 10000 }, { buybackType: "둘 다", newBuybackEok: 50 }))).toBe(true);
    expect(isCancelOnlySmallBuy(co("b", { marketCapEok: 10000 }, { buybackType: "둘 다", newBuybackEok: 150 }))).toBe(false);
  });
  it("신규 장내매입은 이 감점 대상이 아니다", () => {
    expect(isCancelOnlySmallBuy(co("a", { marketCapEok: 10000 }, { buybackType: "신규 장내매입", newBuybackEok: 1 }))).toBe(false);
  });
});

describe("판정·순위", () => {
  it("재무안정성 30 미만·유동성 25 미만은 점수와 무관하게 제외", () => {
    const s = { dividend: 99, stability: 29, growth: 99, valuation: 99, valueUp: 99, liquidityGovernance: 99, flow: 99 };
    expect(verdictOf(90, s, P)).toBe("제외");
    expect(verdictOf(90, { ...s, stability: 30, liquidityGovernance: 24 }, P)).toBe("제외");
  });
  it("75/65/50 경계", () => {
    const s = { dividend: 50, stability: 50, growth: 50, valuation: 50, valueUp: 50, liquidityGovernance: 50, flow: 50 };
    expect(verdictOf(75, s, P)).toBe("핵심 후보");
    expect(verdictOf(74.99, s, P)).toBe("통과");
    expect(verdictOf(53.75, s, P)).toBe("주의");
    expect(verdictOf(49.9, s, P)).toBe("제외");
  });
  it("동점은 같은 순위, 섹터 내 순위는 섹터끼리만", () => {
    const r = scoreAll(
      [co("a"), co("b"), co("c", { sector: "대형 일반지주", scores: { dividend: 90, stability: 90, growth: 90, valuation: 90, valueUp: 90, liquidityGovernance: 90 } })],
      { weights: W, params: P },
    );
    const by = Object.fromEntries(r.map((x) => [x.company.name, x]));
    expect(by.c.rank).toBe(1);
    expect(by.a.rank).toBe(2);
    expect(by.b.rank).toBe(2);
    expect(by.a.sectorRank).toBe(1);
  });
  it("⚠ 수급 점수가 비어 있으면 0이 아니라 중립 60을 쓰고 표시한다", () => {
    const [x] = scoreAll([co("a", {}, { flowScore: null })], { weights: W, params: P });
    expect(x.scores.flow).toBe(NEUTRAL_FLOW_SCORE);
    expect(x.flowScoreImputed).toBe(true);
  });
  it("배당수익률이 비어 있으면 5% 허들은 「자료없음」", () => {
    const [x] = scoreAll([co("a", { dividendYield: null })], { weights: W, params: P });
    expect(x.hurdle).toBe("자료없음");
  });
});

describe("포트폴리오", () => {
  const universe = scoreAll(
    [
      co("은행A", { dividendYield: 0.06, totalShareholderYield: 0.1 }),
      co("지주B", { sector: "대형 일반지주", dividendYield: 0.03 }),
      co("현대지에프홀딩스", { sector: "대형 일반지주", dividendYield: 0.04 }),
      co("미확인C", { sector: "산업재·소재·자동차부품", dividendYield: null }),
    ],
    { weights: W, params: P },
  );

  it("현대지에프홀딩스는 섹터와 달리 소비재·식품·유통 버킷", () => {
    expect(bucketOf("현대지에프홀딩스", "대형 일반지주")).toBe("소비재·식품·유통");
    expect(bucketOf("아무개", "산업재·소재·자동차부품")).toBe("산업재·소재 위성");
  });

  it("가중 현금배당 — 확인된 비중만 분모, 엑셀식(빈칸=0%)은 따로", () => {
    const s = summarizePortfolio([{ name: "은행A", weightPct: 50 }, { name: "미확인C", weightPct: 50 }], universe);
    expect(s.cashYield).toBeCloseTo(0.06);
    expect(s.cashYieldExcelStyle).toBeCloseTo(0.03);
    expect(s.yieldCoveragePct).toBeCloseTo(50);
    expect(ruleWarnings(s, P).some((w) => w.key === "yieldCoverage")).toBe(true);
  });

  it("총환원은 확인 종목만 · 확인 비중을 함께", () => {
    const s = summarizePortfolio([{ name: "은행A", weightPct: 40 }, { name: "지주B", weightPct: 60 }], universe);
    expect(s.tsrConfirmed).toBeCloseTo(0.1);
    expect(s.tsrCoveragePct).toBeCloseTo(40);
  });

  it("비중 합계가 100이 아니면 경고, 정규화하면 사라진다", () => {
    const h = [{ name: "은행A", weightPct: 30 }, { name: "지주B", weightPct: 30 }];
    expect(ruleWarnings(summarizePortfolio(h, universe), P).some((w) => w.key === "weightSum")).toBe(true);
    const n = normalizeWeights(h);
    expect(n.reduce((a, x) => a + x.weightPct, 0)).toBeCloseTo(100);
    expect(ruleWarnings(summarizePortfolio(n, universe), P).some((w) => w.key === "weightSum")).toBe(false);
  });

  it("정규화는 현금 비중을 남겨 두고 반올림 오차를 한 종목에 모은다", () => {
    const n = normalizeWeights([{ name: "a", weightPct: 1 }, { name: "b", weightPct: 1 }, { name: "c", weightPct: 1 }], 10);
    expect(n.reduce((a, x) => a + x.weightPct, 0)).toBeCloseTo(90);
  });

  it("금융 50% 초과 → 금리·신용·부동산 문구, 단일 20% 초과 → 경고", () => {
    const s = summarizePortfolio([{ name: "은행A", weightPct: 55 }, { name: "지주B", weightPct: 45 }], universe);
    const w = ruleWarnings(s, P);
    expect(w.find((x) => x.key === "finRebalance")?.message).toContain("금리·신용·부동산 경기가 나빠질 때 여러 종목이 함께 흔들릴 수 있습니다");
    expect(w.some((x) => x.key === "singleRebalance")).toBe(true);
  });

  it("단일 20~25%는 「주의」(경고 아님), 금융이 하한보다 낮으면 주의", () => {
    const s = summarizePortfolio(
      [{ name: "은행A", weightPct: 22 }, { name: "지주B", weightPct: 20 }, { name: "현대지에프홀딩스", weightPct: 20 }, { name: "미확인C", weightPct: 20 }],
      universe,
    );
    const w = ruleWarnings(s, P);
    expect(w.find((x) => x.key === "singleMax")?.level).toBe("주의");
    expect(w.some((x) => x.key === "singleRebalance")).toBe(false);
    expect(w.some((x) => x.key === "finMin")).toBe(true);
  });

  it("금융 45~50%는 주의(권장 상한), 50% 초과부터 경고", () => {
    const s = summarizePortfolio([{ name: "은행A", weightPct: 48 }, { name: "지주B", weightPct: 52 }], universe);
    const w = ruleWarnings(s, P);
    expect(w.find((x) => x.key === "finMax")?.level).toBe("주의");
    expect(w.some((x) => x.key === "finRebalance")).toBe(false);
  });

  it("후보군에 없는 종목은 빼고 알린다", () => {
    const s = summarizePortfolio([{ name: "없는회사", weightPct: 100 }], universe);
    expect(s.unknownNames).toEqual(["없는회사"]);
    expect(ruleWarnings(s, P).some((x) => x.key === "unknown")).toBe(true);
  });
});

describe("인컴 계산", () => {
  const universe = scoreAll([co("은행A", { dividendYield: 0.05 }), co("미확인C", { dividendYield: null })], { weights: W, params: P });

  it("투자금 1억 · 5% → 연 500만 원 · 월 41.7만 원 · 목표 600만이면 83% · 필요 투자금 1.2억", () => {
    const s = summarizePortfolio([{ name: "은행A", weightPct: 100 }], universe);
    const r = incomeFromPortfolio(s, 100_000_000, 6_000_000);
    expect(r.annualDividendKrw).toBeCloseTo(5_000_000);
    expect(r.monthlyAvgKrw).toBeCloseTo(416_666.67, 1);
    expect(r.targetAchievement).toBeCloseTo(5 / 6);
    expect(r.requiredInvestmentKrw).toBeCloseTo(120_000_000);
  });

  it("⚠ 수익률 미확인 종목은 배당 0이 아니라 「계산 못 함」으로 따로 모은다", () => {
    const s = summarizePortfolio([{ name: "은행A", weightPct: 50 }, { name: "미확인C", weightPct: 50 }], universe);
    const r = incomeFromPortfolio(s, 100_000_000, null);
    expect(r.lines.find((l) => l.name === "미확인C")?.annualDividendKrw).toBeNull();
    expect(r.unconfirmedAmountKrw).toBeCloseTo(50_000_000);
    expect(r.annualDividendKrw).toBeCloseTo(2_500_000);
    expect(r.targetAchievement).toBeNull();
  });

  it("현금 비중은 배당 0%로 분모에 들어간다(미확인이 아니다)", () => {
    const s = summarizePortfolio([{ name: "은행A", weightPct: 80 }], universe, 20);
    expect(s.cashYield).toBeCloseTo(0.04);
    expect(s.yieldCoveragePct).toBeCloseTo(100);
  });
});

describe("배당 성장", () => {
  it("요청서 기본 예시 — 12년 후 7.00% vs 7.18%로 역전", () => {
    expect(yieldOnCost(0.07, 0, 12)).toBeCloseTo(0.07, 10);
    expect(yieldOnCost(0.04, 0.05, 12)).toBeCloseTo(0.0718342530, 8);
    expect(crossoverYear({ initialYield: 0.07, dpsGrowth: 0 }, { initialYield: 0.04, dpsGrowth: 0.05 })).toBe(12);
  });
  it("10년 누적 배당(100당) — 엑셀 70 · 50.31", () => {
    expect(cumulativeDividendPer100(0.07, 0, 10)).toBeCloseTo(70, 10);
    expect(cumulativeDividendPer100(0.04, 0.05, 10)).toBeCloseTo(50.31157014, 6);
  });
  it("총수익률 근사 + 이중 계산 경고", () => {
    expect(approxTotalReturn({ initialYield: 0.04, dpsGrowth: 0.05, buybackEffect: 0.01, valuationChange: 0 }).value).toBeCloseTo(0.1);
    const d = approxTotalReturn({ initialYield: 0.04, dpsGrowth: 0.05, buybackEffect: 0.01, buybackInDpsGrowth: true });
    expect(d.value).toBeCloseTo(0.09);
    expect(d.doubleCountWarning).toContain("이중 계산");
  });
  it("물가로 깎은 실질 YOC", () => {
    expect(realYieldOnCost(0.04, 0.05, 0.02, 10)).toBeCloseTo((0.04 * 1.05 ** 10) / 1.02 ** 10);
  });
  it("따라잡지 못하면 null", () => {
    expect(crossoverYear({ initialYield: 0.07, dpsGrowth: 0.05 }, { initialYield: 0.04, dpsGrowth: 0.05 })).toBeNull();
  });
});

describe("모델 JSON 검증", () => {
  it("무엇이 잘못됐는지 전부 모아 알린다", () => {
    const r = validateModel({ meta: { modelAsOf: "2026/12/24" }, weights: {}, params: {}, companies: [], portfolios: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.some((e) => e.includes("기준일"))).toBe(true);
      expect(r.errors.some((e) => e.includes("해시"))).toBe(true);
      expect(r.errors.some((e) => e.includes("후보 기업이 없습니다"))).toBe(true);
    }
  });
  it("포트폴리오 종목이 후보군에 없으면 거른다", () => {
    const r = validateModel({
      meta: { modelAsOf: "2026-12-24", sha256: "a".repeat(64) }, weights: W, params: P,
      companies: [co("은행A")], portfolios: [{ title: "x", holdings: [{ name: "없음", weightPct: 100 }] }],
    });
    expect(r.ok).toBe(false);
  });
});
