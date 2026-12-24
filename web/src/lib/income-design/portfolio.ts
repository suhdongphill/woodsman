/**
 * 배당주 인컴 설계 — 포트폴리오 가중평균·버킷·규칙 경고·인컴 계산.
 *
 * 엑셀 원식(포트폴리오_예시 23·41·59행):
 *   가중 현금배당 = Σ(비중×수익률) / Σ비중           ⚠ 엑셀은 수익률 빈칸 종목도 분모에 넣는다 = 빈칸을 0%로 읽는다.
 *   총환원(확인분) = Σ(비중×총환원) / Σ(총환원 확인 비중)
 *   가중 최종점수 = Σ(비중×최종점수) / Σ비중
 *
 * ⚠ 여기서는 현금배당도 **확인된 비중만** 분모로 쓰고 확인 비중(`yieldCoveragePct`)을 함께 낸다(원칙 「미확인 ≠ 0」).
 *   세 기본안은 수익률이 다 채워져 있어 엑셀과 값이 같다(verify가 확인).
 * ⚠ 규칙을 벗어나도 막지 않는다 — 경고에 「어떤 위험이 커지는지」를 적는다(요청서 §7).
 */
import type { Bucket, Company, ModelParams, PortfolioHolding, Sector } from "./types";
import type { ScoredCompany } from "./score";

/** 섹터와 위험 묶음이 다른 종목 — 엑셀 H열 수식과 모델_가중치 C49 「현대지에프홀딩스는 유통 위험 버킷」. */
export const BUCKET_OVERRIDES: Readonly<Record<string, Bucket>> = { 현대지에프홀딩스: "소비재·식품·유통" };

export function bucketOf(name: string, sector: Sector): Bucket {
  const o = BUCKET_OVERRIDES[name];
  if (o) return o;
  if (sector === "금융지주") return "금융지주";
  if (sector === "대형 일반지주") return "대형 일반지주";
  if (sector === "소비재·식품·패션") return "소비재·식품·유통";
  return "산업재·소재 위성";
}

export interface PortfolioLine {
  name: string;
  weightPct: number;
  company: Company;
  scored: ScoredCompany;
  bucket: Bucket;
}

export interface PortfolioSummary {
  lines: PortfolioLine[];
  /** 찾지 못한 종목명(후보군에 없음) */
  unknownNames: string[];
  weightSumPct: number;
  cashWeightPct: number;
  /** 확인된 수익률 종목 기준 가중 현금배당수익률. 확인 비중이 0이면 null. */
  cashYield: number | null;
  /** 엑셀과 같은 방식(빈칸=0%) — 대조용. 화면에 내지 않는다. */
  cashYieldExcelStyle: number | null;
  yieldCoveragePct: number;
  tsrConfirmed: number | null;
  tsrCoveragePct: number;
  finalScore: number | null;
  penalty: number | null;
  buckets: Record<Bucket, number>;
  maxSinglePct: number;
  maxSingleName: string | null;
  count: number;
}

const BUCKETS: Bucket[] = ["금융지주", "대형 일반지주", "소비재·식품·유통", "산업재·소재 위성"];

/**
 * @param holdings 종목과 비중(%). 비중 합계 + `cashPct`가 100이 아니어도 계산한다(경고는 `ruleWarnings`).
 * @param cashPct 현금 비중(%) — 배당이 없는 자리라 수익률 분모에 0%로 들어간다(미확인이 아니라 「배당 없음」이 사실이다).
 */
export function summarizePortfolio(
  holdings: PortfolioHolding[],
  scored: ScoredCompany[],
  cashPct = 0,
): PortfolioSummary {
  const byName = new Map(scored.map((s) => [s.company.name, s]));
  const lines: PortfolioLine[] = [];
  const unknownNames: string[] = [];
  for (const h of holdings) {
    if (!(h.weightPct > 0)) continue;
    const s = byName.get(h.name);
    if (!s) {
      unknownNames.push(h.name);
      continue;
    }
    lines.push({ name: h.name, weightPct: h.weightPct, company: s.company, scored: s, bucket: bucketOf(h.name, s.company.sector) });
  }
  const stockSum = lines.reduce((a, l) => a + l.weightPct, 0);
  const total = stockSum + cashPct;

  const yLines = lines.filter((l) => l.company.dividendYield !== null);
  const yWeight = yLines.reduce((a, l) => a + l.weightPct, 0) + cashPct;
  const yNum = yLines.reduce((a, l) => a + l.weightPct * (l.company.dividendYield as number), 0);

  const tLines = lines.filter((l) => l.company.totalShareholderYield !== null);
  const tWeight = tLines.reduce((a, l) => a + l.weightPct, 0);
  const tNum = tLines.reduce((a, l) => a + l.weightPct * (l.company.totalShareholderYield as number), 0);

  const buckets = Object.fromEntries(BUCKETS.map((b) => [b, 0])) as Record<Bucket, number>;
  for (const l of lines) buckets[l.bucket] += l.weightPct;

  let maxSinglePct = 0;
  let maxSingleName: string | null = null;
  for (const l of lines)
    if (l.weightPct > maxSinglePct) {
      maxSinglePct = l.weightPct;
      maxSingleName = l.name;
    }

  return {
    lines,
    unknownNames,
    weightSumPct: total,
    cashWeightPct: cashPct,
    cashYield: yWeight > 0 ? yNum / yWeight : null,
    cashYieldExcelStyle: total > 0 ? yNum / total : null,
    yieldCoveragePct: total > 0 ? (yWeight / total) * 100 : 0,
    tsrConfirmed: tWeight > 0 ? tNum / tWeight : null,
    tsrCoveragePct: stockSum > 0 ? (tWeight / stockSum) * 100 : 0,
    // 점수·감점은 종목 비중으로만 가중한다(현금에는 점수가 없다). 엑셀은 현금 칸이 없어 Σ비중 = 종목 합.
    finalScore: stockSum > 0 ? lines.reduce((a, l) => a + l.weightPct * l.scored.final, 0) / stockSum : null,
    penalty: stockSum > 0 ? lines.reduce((a, l) => a + l.weightPct * l.scored.penalty, 0) / stockSum : null,
    buckets,
    maxSinglePct,
    maxSingleName,
    count: lines.length,
  };
}

export type WarningLevel = "주의" | "경고";
export interface RuleWarning {
  key: string;
  level: WarningLevel;
  message: string;
}

const pct = (n: number) => `${Math.round(n * 10) / 10}%`;
const WEIGHT_TOLERANCE = 0.05; // 입력 반올림(0.1%p 단위)으로 99.99가 경고가 되지 않게

/**
 * 규칙 점검 — 범위는 엑셀 「모델_가중치」 44~58행, 설명 문구는 같은 시트 C열과 「섹터별_요약」 원칙을 옮겼다.
 * ⚠ 숫자를 여기서 새로 정하지 않는다(전부 params에서 온다).
 */
export function ruleWarnings(s: PortfolioSummary, p: ModelParams): RuleWarning[] {
  const w: RuleWarning[] = [];
  if (Math.abs(s.weightSumPct - 100) > WEIGHT_TOLERANCE)
    w.push({
      key: "weightSum",
      level: "경고",
      message: `비중 합계가 ${pct(s.weightSumPct)}입니다. 100%가 아니면 예상 배당금과 가중평균이 실제 투자와 달라집니다. 「자동 정규화」로 맞추세요.`,
    });
  if (s.unknownNames.length)
    w.push({ key: "unknown", level: "경고", message: `후보군에 없는 종목은 계산에서 뺐습니다: ${s.unknownNames.join(", ")}` });

  const fin = s.buckets["금융지주"];
  if (fin > p.rebalanceFin)
    w.push({
      key: "finRebalance",
      level: "경고",
      message: `금융지주 합산 ${pct(fin)} — 재검토 기준 ${p.rebalanceFin}%를 넘었습니다. 금리·신용·부동산 경기가 나빠질 때 여러 종목이 함께 흔들릴 수 있습니다.`,
    });
  else if (fin > p.finMax)
    w.push({
      key: "finMax",
      level: "주의",
      message: `금융지주 합산 ${pct(fin)} — 권장 상한 ${p.finMax}%를 넘었습니다. 은행 여러 종목이어도 금리·신용·부동산·규제 위험을 함께 집니다.`,
    });
  else if (fin < p.finMin)
    w.push({
      key: "finMin",
      level: "주의",
      message: `금융지주 합산 ${pct(fin)} — 권장 하한 ${p.finMin}%보다 낮습니다. 분기배당 현금흐름의 중심이 약해질 수 있습니다.`,
    });

  if (s.maxSinglePct > p.rebalanceSingle)
    w.push({
      key: "singleRebalance",
      level: "경고",
      message: `${s.maxSingleName} ${pct(s.maxSinglePct)} — 재검토 기준 ${p.rebalanceSingle}%를 넘었습니다. 한 회사의 배당 축소·실적 쇼크가 포트폴리오 인컴을 직접 깎습니다.`,
    });
  else if (s.maxSinglePct > p.singleMax)
    w.push({
      key: "singleMax",
      level: "주의",
      message: `${s.maxSingleName} ${pct(s.maxSinglePct)} — 단일 종목 상한 ${p.singleMax}%를 넘었습니다. 핵심 후보라도 한 종목에 기대는 몫이 커집니다.`,
    });

  const large = s.buckets["대형 일반지주"];
  if (large > p.largeMax)
    w.push({
      key: "largeMax",
      level: "주의",
      message: `대형 일반지주 ${pct(large)} — 권장 상단 ${p.largeMax}%를 넘었습니다. NAV 할인이 줄지 않거나 소각이 멈추면 총수익률이 크게 낮아집니다(의도한 총수익 틸트인지 확인).`,
    });
  else if (large < p.largeMin)
    w.push({
      key: "largeMin",
      level: "주의",
      message: `대형 일반지주 ${pct(large)} — 권장 하한 ${p.largeMin}%보다 낮습니다. NAV 할인 축소·소각·배당 성장 축이 약해집니다.`,
    });

  const cons = s.buckets["소비재·식품·유통"];
  if (cons > p.consumerMax)
    w.push({
      key: "consumerMax",
      level: "주의",
      message: `소비재·식품·유통 ${pct(cons)} — 권장 상단 ${p.consumerMax}% 안팎을 넘었습니다. 내수 소비가 둔화될 때 함께 흔들릴 수 있습니다.`,
    });
  else if (cons < p.consumerMin)
    w.push({
      key: "consumerMin",
      level: "주의",
      message: `소비재·식품·유통 ${pct(cons)} — 권장 하한 ${p.consumerMin}%보다 낮습니다. 방어·현금흐름 축이 약해집니다.`,
    });

  const ind = s.buckets["산업재·소재 위성"];
  if (ind > p.industrialMax)
    w.push({
      key: "industrialMax",
      level: "주의",
      message: `산업재·소재 위성 ${pct(ind)} — 상한 ${p.industrialMax}%를 넘었습니다. 화학·철강 사이클과 낮은 유동성 위험이 커집니다.`,
    });

  if (s.count > 0 && s.count < p.minCount)
    w.push({
      key: "countMin",
      level: "주의",
      message: `종목 ${s.count}개 — 권장 ${p.minCount}~${p.maxCount}개보다 적습니다. 한 종목의 배당 변화가 전체 인컴에 크게 작용합니다.`,
    });
  else if (s.count > p.maxCount)
    w.push({
      key: "countMax",
      level: "주의",
      message: `종목 ${s.count}개 — 권장 ${p.minCount}~${p.maxCount}개보다 많습니다. 점수가 낮은 종목까지 담게 될 수 있습니다.`,
    });

  if (s.penalty !== null && s.penalty >= p.weightedPenaltyWarn)
    w.push({
      key: "penalty",
      level: "주의",
      message: `가중 레드플래그 감점 ${s.penalty.toFixed(2)}점 — 기준 ${p.weightedPenaltyWarn}점 이상입니다. 종목별 감점 사유를 확인하세요.`,
    });
  if (s.yieldCoveragePct < 100 - WEIGHT_TOLERANCE)
    w.push({
      key: "yieldCoverage",
      level: "주의",
      message: `배당수익률이 미확인인 종목이 있어 가중 현금배당은 확인된 ${pct(s.yieldCoveragePct)}만으로 계산했습니다(빈칸을 0%로 보지 않습니다).`,
    });
  return w;
}

/** 합계를 100으로 맞춘다(현금 비중은 그대로 두고 종목만 늘리거나 줄인다). 소수 첫째 자리로 반올림하고 남는 오차는 가장 큰 종목에 얹는다. */
export function normalizeWeights(holdings: PortfolioHolding[], cashPct = 0): PortfolioHolding[] {
  const target = 100 - cashPct;
  const sum = holdings.reduce((a, h) => a + (h.weightPct > 0 ? h.weightPct : 0), 0);
  if (sum <= 0 || target <= 0) return holdings.map((h) => ({ ...h }));
  const out = holdings.map((h) => ({ ...h, weightPct: h.weightPct > 0 ? Math.round(((h.weightPct * target) / sum) * 10) / 10 : 0 }));
  const diff = Math.round((target - out.reduce((a, h) => a + h.weightPct, 0)) * 10) / 10;
  if (diff !== 0) {
    let i = 0;
    out.forEach((h, j) => {
      if (h.weightPct > out[i].weightPct) i = j;
    });
    out[i].weightPct = Math.round((out[i].weightPct + diff) * 10) / 10;
  }
  return out;
}

export interface IncomeLine {
  name: string;
  amountKrw: number;
  annualDividendKrw: number | null;
}

export interface IncomeResult {
  lines: IncomeLine[];
  /** 확인된 종목만 합친 연간 배당금 */
  annualDividendKrw: number;
  monthlyAvgKrw: number;
  /** 수익률 미확인으로 배당금을 계산하지 못한 투자금 */
  unconfirmedAmountKrw: number;
  /** 목표 연간 배당 대비 달성률(0~). 목표가 없으면 null. */
  targetAchievement: number | null;
  /** 같은 가중 수익률로 목표를 채우는 데 필요한 투자금. 수익률이 없거나 0이면 null. */
  requiredInvestmentKrw: number | null;
}

/**
 * 투자금 → 예상 배당금(세전). ⚠ 세율은 아직 넣지 않았다 — 1차 출처(국세청·법령) 확인 뒤 3번 조각에서.
 * @param targetAnnualKrw 목표 연간 배당금(월 목표면 ×12 해서 넘긴다)
 */
export function incomeFromPortfolio(s: PortfolioSummary, investmentKrw: number, targetAnnualKrw: number | null): IncomeResult {
  const total = s.weightSumPct;
  const lines: IncomeLine[] = s.lines.map((l) => {
    const amount = total > 0 ? (investmentKrw * l.weightPct) / total : 0;
    const y = l.company.dividendYield;
    return { name: l.name, amountKrw: amount, annualDividendKrw: y === null ? null : amount * y };
  });
  const annual = lines.reduce((a, l) => a + (l.annualDividendKrw ?? 0), 0);
  const unconfirmed = lines.filter((l) => l.annualDividendKrw === null).reduce((a, l) => a + l.amountKrw, 0);
  const y = s.cashYield;
  return {
    lines,
    annualDividendKrw: annual,
    monthlyAvgKrw: annual / 12,
    unconfirmedAmountKrw: unconfirmed,
    targetAchievement: targetAnnualKrw && targetAnnualKrw > 0 ? annual / targetAnnualKrw : null,
    requiredInvestmentKrw: targetAnnualKrw && y && y > 0 ? targetAnnualKrw / y : null,
  };
}
