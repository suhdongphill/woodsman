/**
 * 배당주 인컴 설계 — 점수·레드플래그·판정·순위. 엑셀 수식과 같은 결과를 낸다(대조: scripts/income-design/verify.ts).
 *
 * 엑셀 원식:
 *   가중점수 = Σ(항목점수×가중치) / Σ가중치            (점수_순위 K열 — 엑셀은 **항상** 합계로 나눠 정규화한다)
 *   감점     = MIN(상한, 플래그 합)                    (리스크_수급 AQ열)
 *   최종점수 = 가중점수 − 감점
 *   판정     = 재무안정성<30 또는 유동성·지배구조<25 → 제외, 아니면 75/65/50 경계 (P열)
 *
 * ⚠ 엑셀과 다르게 한 곳(원칙 「미확인 ≠ 0」):
 *   - 수급 판정: 외국인·기관 20일 중 **한쪽만** 비어 있으면 엑셀은 빈칸을 0으로 읽어 「외국인 순매수/중립」이 된다.
 *     여기서는 「미확인·중립」으로 둔다. 2026-12-24 데이터에는 그런 행이 없어 결과는 같다(verify가 확인).
 *   - 수급 점수가 비어 있으면 엑셀 INDEX는 0을 돌려준다. 여기서는 엑셀 README의 규칙대로 중립 60을 쓰고 `flowScoreImputed`를 켠다.
 */
import type { AutoScore } from "./auto-score";
import type { ScoreGap } from "./score-gap";
import type { Company, ModelParams, Reliability, ScoreKey, Verdict, Weights } from "./types";
import { SCORE_KEYS } from "./types";

export const NEUTRAL_FLOW_SCORE = 60; // 엑셀 README·모델_가중치 C10 「미확인 종목은 중립 60점」

export type FlowVerdict =
  | "미확인·중립"
  | "동반 순매도"
  | "외국인 매도·기관 흡수"
  | "외국인 매도·기관 일부 흡수"
  | "외국인 순매수/중립";

export function flowVerdict(foreign20d: number | null, inst20d: number | null): FlowVerdict {
  if (foreign20d === null || inst20d === null) return "미확인·중립";
  if (foreign20d < 0 && inst20d < 0) return "동반 순매도";
  if (foreign20d < 0 && inst20d >= -foreign20d) return "외국인 매도·기관 흡수";
  if (foreign20d < 0 && inst20d > 0) return "외국인 매도·기관 일부 흡수";
  // 외국인 <0 · 기관 0 은 엑셀에서 「기타」 — 감점 없음. 이름만 중립으로 묶는다.
  return "외국인 순매수/중립";
}

export interface RedFlag {
  key: string;
  label: string;
  points: number;
}

/** 신규 매입 ÷ 시가총액. 둘 중 하나라도 미확인이면 null. */
export function newBuybackToMarketCap(c: Company): number | null {
  const n = c.risk.newBuybackEok;
  const m = c.marketCapEok;
  if (n === null || m === null || m === 0) return null;
  return n / m;
}

/**
 * 「보유분 소각 중심·신규매입 시총 1% 미만」 — 엑셀 AQ열의 그 항을 그대로 옮겼다.
 * 소각 비율이 2% 이상이면 주당가치 효과를 인정해 감점하지 않는다.
 */
export function isCancelOnlySmallBuy(c: Company): boolean {
  const t = c.risk.buybackType;
  if (t !== "보유 자사주 소각" && t !== "둘 다") return false;
  const ratio = c.risk.buybackShareRatio;
  if (ratio !== null && ratio >= 0.02) return false;
  const p = newBuybackToMarketCap(c);
  return (
    (p !== null && p < 0.01) ||
    (p === null && ratio !== null && ratio < 0.01) ||
    (t === "보유 자사주 소각" && c.risk.newBuybackEok === null)
  );
}

export function redFlags(c: Company, p: ModelParams): RedFlag[] {
  const r = c.risk;
  const out: RedFlag[] = [];
  const fv = flowVerdict(r.foreign20d, r.inst20d);
  if (fv === "동반 순매도") out.push({ key: "jointSelling", label: "외국인·기관 동반 순매도", points: p.pJointSelling });
  else if (fv === "외국인 매도·기관 흡수" || fv === "외국인 매도·기관 일부 흡수")
    out.push({ key: "foreignSell", label: "외국인 순매도(기관 흡수)", points: p.pForeignSellInstAbsorb });
  if (r.insiderSale === "매도-일반") out.push({ key: "insiderSale", label: "최대주주 매도", points: p.pInsiderSale });
  else if (r.insiderSale === "매도-사유명확·지분유지")
    out.push({ key: "insiderSaleClear", label: "최대주주 매도(사유 명확)", points: p.pInsiderSaleClear });
  if (r.nextQuarterLoss === "예") out.push({ key: "nextQuarterLoss", label: "다음 분기 적자 전망", points: p.pNextQuarterLoss });
  if (r.outlook2027 === "하향") out.push({ key: "outlookDown", label: "실적 전망 하향", points: p.pOutlookDown });
  const dep = r.subsidiaryDependence;
  if (dep !== null && dep >= 0.7) out.push({ key: "dependence70", label: "핵심 자회사 의존도 70%+", points: p.pDependence70 });
  else if (dep !== null && dep >= 0.5) out.push({ key: "dependence50", label: "핵심 자회사 의존도 50~70%", points: p.pDependence50 });
  if (r.navDirectHit === "예") out.push({ key: "navDirectHit", label: "자회사 지분가치 하락 NAV 직격", points: p.pNavDirectHit });
  if (r.oneOffProfit === "예") out.push({ key: "oneOff", label: "일회성 이익 의존", points: p.pOneOff });
  if (isCancelOnlySmallBuy(c))
    out.push({ key: "cancelOnlySmallBuy", label: "보유분 소각 중심·신규매입 시총 1% 미만", points: p.pCancelOnlySmallBuy });
  if (r.dividendCut === "예") out.push({ key: "dividendCut", label: "배당 축소 확인", points: p.pDividendCut });
  return out;
}

export function redFlagPenalty(flags: RedFlag[], cap: number): number {
  return Math.min(cap, flags.reduce((s, f) => s + f.points, 0));
}

export function weightSum(w: Weights): number {
  return SCORE_KEYS.reduce((s, k) => s + w[k], 0);
}

/** 항목 점수 7개(수급은 미확인이면 중립 60). */
export function itemScores(c: Company): { scores: Record<ScoreKey, number>; flowScoreImputed: boolean } {
  const imputed = c.risk.flowScore === null;
  return {
    scores: { ...c.scores, flow: imputed ? NEUTRAL_FLOW_SCORE : (c.risk.flowScore as number) },
    flowScoreImputed: imputed,
  };
}

/**
 * 가중점수. `normalize`가 참이면(엑셀과 같음) 가중치 합으로 나누고, 거짓이면 100으로 나눈다.
 * 가중치 합이 0이면 null(엑셀은 빈 문자열).
 */
export function weightedScore(scores: Record<ScoreKey, number>, w: Weights, normalize = true): number | null {
  const sum = weightSum(w);
  if (sum === 0) return null;
  const num = SCORE_KEYS.reduce((s, k) => s + scores[k] * w[k], 0);
  return num / (normalize ? sum : 100);
}

export function verdictOf(final: number, scores: Record<ScoreKey, number>, p: ModelParams): Verdict {
  if (scores.stability < p.stabilityExclude || scores.liquidityGovernance < p.liquidityExclude) return "제외";
  if (final >= p.coreMin) return "핵심 후보";
  if (final >= p.passMin) return "통과";
  if (final >= p.cautionMin) return "주의";
  return "제외";
}

export interface ScoredCompany {
  company: Company;
  scores: Record<ScoreKey, number>;
  flowScoreImputed: boolean;
  weighted: number;
  flags: RedFlag[];
  penalty: number;
  final: number;
  rank: number;
  sectorRank: number;
  verdict: Verdict;
  /** 현금배당 허들(5%) — 수익률이 미확인이면 「자료없음」 */
  hurdle: "충족" | "미달" | "자료없음";
  reliability: Reliability;
  /** 자동 채점(auto-score.ts) — 붙이는 것은 부르는 쪽이 한다 */
  auto?: AutoScore;
  /** 자동 점수와 다른 까닭(score-gap.ts) — 자동 순위가 있는 종목만. 붙이는 것은 부르는 쪽이 한다 */
  gap?: ScoreGap;
  /** 관리자 관심 표시 — 붙이는 것은 부르는 쪽이 한다 */
  picked?: boolean;
}

// 부동소수 비교 오차(80.05 vs 80.04999…)로 순위가 갈리지 않게 한다. 엑셀 RANK는 표시값이 아니라 값으로 비교한다.
const EPS = 1e-9;

export interface ScoreOptions {
  weights: Weights;
  params: ModelParams;
  normalize?: boolean;
}

export function scoreAll(companies: Company[], opt: ScoreOptions): ScoredCompany[] {
  const { weights, params, normalize = true } = opt;
  const base = companies.map((company) => {
    const { scores, flowScoreImputed } = itemScores(company);
    const w = weightedScore(scores, weights, normalize);
    if (w === null) throw new Error("가중치 합계가 0이라 점수를 계산할 수 없습니다.");
    const flags = redFlags(company, params);
    const penalty = redFlagPenalty(flags, params.penaltyCap);
    const final = w - penalty;
    const y = company.dividendYield;
    return {
      company,
      scores,
      flowScoreImputed,
      weighted: w,
      flags,
      penalty,
      final,
      verdict: verdictOf(final, scores, params),
      hurdle: (y === null ? "자료없음" : y >= params.cashYieldHurdle ? "충족" : "미달") as ScoredCompany["hurdle"],
      reliability: company.risk.reliability,
    };
  });
  return base.map((b) => ({
    ...b,
    rank: 1 + base.filter((o) => o.final > b.final + EPS).length,
    sectorRank: 1 + base.filter((o) => o.company.sector === b.company.sector && o.final > b.final + EPS).length,
  }));
}
