/**
 * 공개 `/income` — ISA 계좌에 **실제로 담긴 것 ∩ 인컴 후보군 ∩ 공개로 켠 종목**(S5 · 2026-12-25). 순수 함수.
 *
 * ⚠ 내보내는 것은 이름·섹터·비중·배당수익률뿐이다(운영자 결정 12/24). 점수·판정·약점·관심 표시·금액을 여기 넣지 않는다.
 * ⚠ 공개 스위치(ModelHolding.published)를 따른다 — 새로 산 종목이 사람 확인 없이 공개되지 않는다.
 * ⚠ 비중은 볼트가 계산한 계좌 비율(현금 포함)이다. 합이 100에서 벗어나면 믿지 않는다(null).
 */
import { trailingYield } from "./auto-score";
import type { Company, Sector } from "./types";

export interface AccountWeightsRow {
  asOf: string;
  cashPct: number;
  holdings: string;
}

export interface AccountHolding {
  code: string;
  name: string;
  weightPct: number;
}

export interface IncomeRow {
  name: string;
  sector: Sector;
  weightPct: number;
  /** 최근 배당 ÷ 현재가(소수). 모르면 null */
  dividendYield: number | null;
}

export interface IncomeView {
  /** 잔고 기준일 YYYY-MM-DD */
  asOf: string;
  daysOld: number;
  /** 배당수익률을 계산한 주가 기준일(가장 오래된 것) */
  priceAsOf: string | null;
  rows: IncomeRow[];
  /** 아래 종목들이 계좌에서 차지하는 비중 합(%) */
  totalPct: number;
  /** 비중으로 가중한 배당수익률 — 수익률을 아는 종목만 */
  weightedYield: number | null;
  unknownYield: number;
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** 계좌 비율 한 행을 푼다. 모양이 틀리거나 합이 100 ± 0.5를 벗어나면 null. */
export function parseAccountWeights(row: AccountWeightsRow): AccountHolding[] | null {
  let list: unknown;
  try {
    list = JSON.parse(row.holdings);
  } catch {
    return null; // 부르는 쪽이 로그를 남기고 「읽지 못함」으로 보인다
  }
  if (!Array.isArray(list) || !finite(row.cashPct)) return null;
  const ok = list.every(
    (h) => h && typeof h.code === "string" && typeof h.name === "string" && finite(h.weightPct) && h.weightPct >= 0,
  );
  if (!ok) return null;
  const holdings = list as AccountHolding[];
  const sum = holdings.reduce((s, h) => s + h.weightPct, row.cashPct);
  return Math.abs(sum - 100) <= 0.5 ? holdings : null;
}

export function buildIncomeView(input: {
  asOf: string;
  holdings: AccountHolding[];
  companies: Company[];
  publishedCodes: ReadonlySet<string>;
  today: string;
}): IncomeView {
  const byCode = new Map(input.companies.map((c) => [c.stockCode, c]));
  const priceDates: string[] = [];
  const rows = input.holdings
    .flatMap((h): IncomeRow[] => {
      const c = byCode.get(h.code);
      if (!c || h.weightPct <= 0 || !input.publishedCodes.has(h.code)) return [];
      const dividendYield = trailingYield(c);
      if (dividendYield !== null && c.auto?.priceAsOf) priceDates.push(c.auto.priceAsOf);
      return [{ name: c.name, sector: c.sector, weightPct: h.weightPct, dividendYield }];
    })
    .sort((a, b) => b.weightPct - a.weightPct);
  const known = rows.filter((r): r is IncomeRow & { dividendYield: number } => r.dividendYield !== null);
  const knownPct = known.reduce((s, r) => s + r.weightPct, 0);
  const asOf = input.asOf.slice(0, 10);
  return {
    asOf,
    daysOld: Math.max(0, Math.round((Date.parse(input.today) - Date.parse(asOf)) / 86_400_000)),
    priceAsOf: priceDates.sort()[0] ?? null,
    rows,
    totalPct: rows.reduce((s, r) => s + r.weightPct, 0),
    weightedYield: knownPct > 0 ? known.reduce((s, r) => s + r.dividendYield * r.weightPct, 0) / knownPct : null,
    unknownYield: rows.length - known.length,
  };
}
