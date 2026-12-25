/**
 * 후보 탐색(거르기·정렬). ⚠ 가짜 기업이다 — 실데이터는 저장소에 없다.
 */
import { describe, expect, it } from "vitest";
import type { Company, ModelParams, Weights } from "./types";
import { scoreAll } from "./score";
import { DEFAULT_FILTER, explore, verdictCounts } from "./explore";

const W: Weights = { dividend: 20, stability: 15, growth: 15, valuation: 15, valueUp: 15, liquidityGovernance: 10, flow: 10 };
const P = {
  cashYieldHurdle: 0.05, penaltyCap: 12,
  pJointSelling: 3, pForeignSellInstAbsorb: 1, pInsiderSale: 2, pInsiderSaleClear: 1, pNextQuarterLoss: 2, pOutlookDown: 2,
  pDependence70: 3, pDependence50: 1.5, pNavDirectHit: 2, pOneOff: 2, pCancelOnlySmallBuy: 1, pDividendCut: 3,
  coreMin: 75, passMin: 65, cautionMin: 50, stabilityExclude: 30, liquidityExclude: 25,
  finMin: 35, finMax: 45, singleMax: 20, largeMin: 20, largeMax: 30, consumerMin: 15, consumerMax: 25,
  industrialMin: 0, industrialMax: 15, minCount: 7, maxCount: 10, rebalanceSingle: 25, rebalanceFin: 50,
  totalReturnTarget: 5, weightedPenaltyWarn: 2,
} as ModelParams;

function co(name: string, score: number, over: Partial<Company> = {}, risk: Partial<Company["risk"]> = {}): Company {
  return {
    name, stockCode: null, sector: "금융지주", coreBusiness: null, marketCapEok: null, growth2027: null, dps: null,
    dividendYield: 0.05, totalShareholderYield: null, pbr: null, navDiscount: null, roe: null, stabilityNote: null,
    valueUpNote: null, riskNote: null, sourceUrl: null, asOfNote: null,
    scores: { dividend: score, stability: score, growth: score, valuation: score, valueUp: score, liquidityGovernance: score },
    ...over,
    risk: {
      foreign5d: null, foreign20d: null, inst5d: null, inst20d: null, foreignOwnership: null, foreignOwnershipChg20d: null,
      buybackType: "없음·미확인", newBuybackEok: null, buybackShareRatio: null, buybackStart: null, buybackEnd: null,
      buybackProgress: null, cancelStatus: null, remainingPromiseEok: null, insiderSale: null, insiderSaleNote: null,
      earningsSurprise: null, earningsNote: null, nextQuarterLoss: null, outlook2027: null, keySubsidiary: null,
      subsidiaryDependence: null, navSensitivity: null, navDirectHit: null, oneOffProfit: null, macroSensitivity: null,
      dividendCut: null, flowScore: score, riskAsOf: null, riskSourceUrl: null, reliability: "보통",
      ...risk,
    },
  };
}

const all = scoreAll(
  [
    co("가", 90, { dividendYield: 0.06 }),
    co("나", 70, { dividendYield: null, sector: "대형 일반지주", coreBusiness: "화학" }),
    co("다", 55, { dividendYield: 0.03 }, { dividendCut: "예", reliability: "낮음" }),
    co("라", 80, { dividendYield: 0.045 }),
  ],
  { weights: W, params: P },
);

describe("후보 탐색 — 거르기", () => {
  it("기본 필터는 전부 보인다", () => {
    expect(explore(all, DEFAULT_FILTER, "final").rows).toHaveLength(4);
  });
  it("⚠ 수익률 하한: 미확인은 0%로 떨어지지 않고 보이며 따로 센다", () => {
    const r = explore(all, { ...DEFAULT_FILTER, minYield: 0.05 }, "final");
    expect(r.rows.map((s) => s.company.name)).toEqual(["가", "나"]);
    expect(r.unknownYield).toBe(1);
    expect(r.hiddenUnknownYield).toBe(0);
  });
  it("미확인을 끄면 숨긴 수를 돌려준다", () => {
    const r = explore(all, { ...DEFAULT_FILTER, minYield: 0.05, includeUnknownYield: false }, "final");
    expect(r.rows.map((s) => s.company.name)).toEqual(["가"]);
    expect(r.hiddenUnknownYield).toBe(1);
  });
  it("검색은 기업명과 핵심사업을 본다", () => {
    expect(explore(all, { ...DEFAULT_FILTER, query: "화학" }, "final").rows.map((s) => s.company.name)).toEqual(["나"]);
  });
  it("섹터·신뢰도·레드플래그", () => {
    expect(explore(all, { ...DEFAULT_FILTER, sectors: ["대형 일반지주"] }, "final").rows).toHaveLength(1);
    expect(explore(all, { ...DEFAULT_FILTER, reliabilities: ["낮음"] }, "final").rows.map((s) => s.company.name)).toEqual(["다"]);
    expect(explore(all, { ...DEFAULT_FILTER, noFlags: true }, "final").rows.map((s) => s.company.name)).not.toContain("다");
  });
});

describe("후보 탐색 — 정렬", () => {
  it("최종점수 내림차순", () => {
    expect(explore(all, DEFAULT_FILTER, "final").rows.map((s) => s.company.name)).toEqual(["가", "라", "나", "다"]);
  });
  it("⚠ 미확인은 오름·내림 모두 맨 뒤", () => {
    expect(explore(all, DEFAULT_FILTER, "dividendYield", true).rows.map((s) => s.company.name)).toEqual(["가", "라", "다", "나"]);
    expect(explore(all, DEFAULT_FILTER, "dividendYield", false).rows.map((s) => s.company.name)).toEqual(["다", "라", "가", "나"]);
  });
});

describe("후보 탐색 — 자동 수집 값 정렬", () => {
  it("auto 가 없는 종목은 맨 뒤", () => {
    const withAuto = all.map((s, i) => ({
      ...s,
      company: { ...s.company, auto: i === 1 ? null : ({ dividendYieldTrailing: 0.01 * (i + 1), errors: [] } as never) },
    }));
    expect(explore(withAuto, DEFAULT_FILTER, "autoYield", true).rows.map((s) => s.company.name)).toEqual(["라", "다", "가", "나"]);
  });
});

describe("판정 개수", () => {
  it("네 판정을 빠짐없이 센다", () => {
    const v = verdictCounts(all);
    expect(v["핵심 후보"] + v["통과"] + v["주의"] + v["제외"]).toBe(4);
  });
});

describe("관심만 보기", () => {
  it("표시한 종목만 남는다", () => {
    const marked = all.map((s, i) => ({ ...s, picked: i === 0 }));
    const r = explore(marked, { ...DEFAULT_FILTER, onlyPicked: true }, "final");
    expect(r.rows.map((s) => s.company.name)).toEqual([marked[0].company.name]);
  });
});
