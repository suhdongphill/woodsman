/**
 * 포트폴리오 고르기(S7 · 2026-12-25). 순수 함수 — 후보군과 규칙에서 안 세 개를 낸다.
 *
 * ## 푸는 문제
 *   Σ(비중 × 값)을 가장 크게. 조건: 종목 상한 · 묶음(금융·대형지주·소비재·산업재) 하한과 상한 · 합 100%.
 *   값 = 배당수익률(배당 우선) · 자동 점수(점수 우선) · 두 순위의 평균(균형).
 *   묶음이 서로 겹치지 않으므로 「묶음 하한을 값이 큰 종목부터 채우고, 남는 몫을 전체에서 값이 큰 순으로 채우기」가
 *   그대로 최적해다(테스트가 모든 경우를 세어 대조한다). 별도 최적화 도구가 필요 없다.
 *
 * ⚠ 숫자를 새로 정하지 않는다 — 상한·하한은 모두 엑셀 「모델_가중치」의 params.
 *   종목 상한 = min(단일 상한, 100 ÷ 최소 종목 수): 최소 종목 수를 저절로 지키게 하는 값이다.
 * ⚠ 배당수익률은 **최근에 실제로 준 배당 ÷ 현재가**다(추정 배당이 아니다). 앞으로도 준다는 뜻이 아니다.
 * ⚠ 여기서 나온 안은 규칙을 계산한 결과다. 고르는 것은 사람이고, 바꾸면 화면이 규칙 경고를 보인다(막지 않는다).
 */
import { trailingYield } from "./auto-score";
import { bucketOf } from "./portfolio";
import type { ScoredCompany } from "./score";
import type { Bucket, Company, ModelParams, PortfolioHolding } from "./types";

/**
 * 배당을 이어 갈 힘이 의심되는 **사실 조건** — 고르기에서 기본으로 뺀다.
 * 최근 사업연도 배당 축소 · 번 것보다 많이 배당 · 직전 분기 순손실 · 연간 순손실.
 */
export function dividendConcerns(c: Company): string[] {
  const d = c.dart;
  const div = d?.dividend;
  const out: string[] = [];
  if (div?.cutYears.includes(div.fy)) out.push("최근 배당 축소");
  if ((div?.payoutRatio ?? 0) > 1) out.push("번 것보다 많이 배당");
  if (d?.lastQuarter?.loss) out.push("직전 분기 순손실");
  if ((d?.finance?.netIncome ?? 0) < 0) out.push("연간 순손실");
  return out;
}

/** 고르기·요약이 쓰는 값으로 바꾼다: 수익률 = 최근 실제 배당, 점수·감점 = 자동. 순위를 못 매긴 종목은 뺀다. */
export function autoBasis(scored: ScoredCompany[]): ScoredCompany[] {
  return scored.flatMap((s) => {
    const y = trailingYield(s.company);
    if (!s.auto || s.auto.final === null || s.auto.unranked || y === null) return [];
    return [
      {
        ...s,
        company: { ...s.company, dividendYield: y, totalShareholderYield: null },
        final: s.auto.final,
        penalty: s.auto.penalty,
        flags: s.auto.flags,
      },
    ];
  });
}

export type Objective = "yield" | "score" | "balance";
export const OBJECTIVES: readonly { key: Objective; label: string; why: string }[] = [
  { key: "yield", label: "배당 우선", why: "규칙 안에서 최근 배당수익률이 가장 높은 조합" },
  { key: "score", label: "점수 우선", why: "규칙 안에서 자동 점수가 가장 높은 조합" },
  { key: "balance", label: "균형", why: "배당 순위와 점수 순위의 평균이 가장 앞선 조합" },
];

export interface BucketLimit {
  bucket: Bucket;
  min: number;
  max: number;
}

export function bucketLimits(p: ModelParams): BucketLimit[] {
  return [
    { bucket: "금융지주", min: p.finMin, max: p.finMax },
    { bucket: "대형 일반지주", min: p.largeMin, max: p.largeMax },
    { bucket: "소비재·식품·유통", min: p.consumerMin, max: p.consumerMax },
    { bucket: "산업재·소재 위성", min: p.industrialMin, max: p.industrialMax },
  ];
}

export interface PickItem {
  name: string;
  bucket: Bucket;
  value: number;
}

export interface PickResult {
  holdings: PortfolioHolding[];
  /** 규칙 안에서 다 채우지 못한 몫(%) */
  cashPct: number;
  notes: string[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const EPS = 1e-9;

/** 묶음 하한 → 나머지 순서로 채운다. 값이 같으면 이름순(결과가 실행마다 바뀌지 않게). */
export function allocate(items: PickItem[], limits: BucketLimit[], cap: number): PickResult {
  const order = [...items].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "ko"));
  const w = new Map<string, number>();
  const used = new Map<Bucket, number>();
  let left = 100;
  const fill = (list: PickItem[], room: (b: Bucket) => number) => {
    for (const it of list) {
      const add = r1(Math.min(cap - (w.get(it.name) ?? 0), room(it.bucket), left));
      if (add <= EPS) continue;
      w.set(it.name, r1((w.get(it.name) ?? 0) + add));
      used.set(it.bucket, r1((used.get(it.bucket) ?? 0) + add));
      left = r1(left - add);
    }
  };
  const notes: string[] = [];
  const at = (b: Bucket) => used.get(b) ?? 0;
  const maxOf = new Map(limits.map((l) => [l.bucket, l.max]));
  for (const l of limits) {
    fill(order.filter((i) => i.bucket === l.bucket), () => l.min - at(l.bucket));
    if (at(l.bucket) < l.min - EPS) notes.push(`${l.bucket} 후보가 모자라 하한 ${l.min}%를 채우지 못했습니다(${at(l.bucket)}%)`);
  }
  fill(order, (b) => (maxOf.get(b) ?? 0) - at(b));
  if (left > EPS) notes.push(`규칙 안에서 담을 후보가 모자라 ${left}%를 현금으로 남겼습니다`);
  return {
    holdings: order.filter((i) => w.has(i.name)).map((i) => ({ name: i.name, weightPct: w.get(i.name) as number })).sort((a, b) => b.weightPct - a.weightPct),
    cashPct: left,
    notes,
  };
}

/** 종목 상한 — 최소 종목 수를 지키게 낮춘다(0.1%p 아래로 버림). */
export const itemCap = (p: ModelParams) => Math.floor(Math.min(p.singleMax, 100 / p.minCount) * 10) / 10;

/** @param pool `autoBasis`를 거친 후보(걸러 낼 것은 부르는 쪽이 먼저 뺀다) */
export function pickPortfolio(pool: ScoredCompany[], p: ModelParams, objective: Objective): PickResult {
  const y = (s: ScoredCompany) => s.company.dividendYield as number;
  /** 나보다 뒤인 종목 수 — 클수록 앞선다 */
  const place = (v: number, all: number[]) => all.filter((x) => x < v - EPS).length;
  const ys = pool.map(y);
  const fs = pool.map((s) => s.final);
  const items = pool.map((s) => ({
    name: s.company.name,
    bucket: bucketOf(s.company.name, s.company.sector),
    value: objective === "yield" ? y(s) : objective === "score" ? s.final : (place(y(s), ys) + place(s.final, fs)) / 2,
  }));
  return allocate(items, bucketLimits(p), itemCap(p));
}
