/**
 * 배당주 인컴 설계 — 후보 탐색(2번 조각 · 2026-12-24): 거르기·정렬·요약.
 *
 * ⚠ 미확인(null) 값은 **0으로 비교하지 않는다**.
 *   - 「배당수익률 ≥ x」로 거르면 미확인 종목은 빠지지 않고 따로 센다(`unknownYield`) — 0%로 읽으면 조용히 사라진다.
 *     기본은 「미확인도 보인다」. 끄면 숨긴 수를 화면이 말한다.
 *   - 정렬에서 미확인은 오름·내림 어느 쪽이든 **맨 뒤**다(0으로 두면 오름차순에서 맨 앞에 와서 「가장 낮다」로 읽힌다).
 */
import type { Reliability, Sector, Verdict } from "./types";
import type { ScoredCompany } from "./score";
import { weaknesses } from "./weakness";

export type SortKey =
  | "final"
  | "autoFinal"
  | "bothHigh"
  | "rankGap"
  | "autoYield"
  | "autoPbr"
  | "autoGrowth"
  | "autoMarketCap"
  | "noCutStreak"
  | "roe5"
  | "weaknessCount"
  | "dividendYield"
  | "totalShareholderYield"
  | "growth2027"
  | "pbr"
  | "roe"
  | "penalty";
export const SORT_LABELS: Record<SortKey, string> = {
  final: "최종점수(엑셀)",
  autoFinal: "자동 점수",
  bothHigh: "두 점수 모두 높은 순위",
  rankGap: "두 점수의 순위 차",
  autoYield: "배당수익률 최근 결산(자동)",
  autoPbr: "PBR(자동)",
  autoGrowth: "차년 EPS 성장(자동)",
  autoMarketCap: "시가총액(자동)",
  noCutStreak: "배당 무감액 연수(DART)",
  roe5: "ROE(DART)",
  weaknessCount: "약점 수",
  dividendYield: "현금배당수익률(E)",
  totalShareholderYield: "총주주환원",
  growth2027: "2027 성장률(E)",
  pbr: "PBR",
  roe: "ROE",
  penalty: "감점",
};

export interface ExploreFilter {
  query: string;
  sectors: Sector[]; // 비면 전체
  verdicts: Verdict[]; // 비면 전체
  reliabilities: Reliability[]; // 비면 전체
  /** 소수(0.05 = 5%). null이면 거르지 않는다. */
  minYield: number | null;
  /** minYield를 걸었을 때 수익률 미확인 종목도 보일지 */
  includeUnknownYield: boolean;
  minFinal: number | null;
  /** 레드플래그가 있는 종목 숨기기 */
  noFlags: boolean;
  /** 자동 약점(weakness.ts)이 있는 종목 숨기기 */
  noWeakness?: boolean;
  /** 관심 표시한 종목만 */
  onlyPicked?: boolean;
}

export const DEFAULT_FILTER: ExploreFilter = {
  query: "",
  sectors: [],
  verdicts: [],
  reliabilities: [],
  minYield: null,
  includeUnknownYield: true,
  minFinal: null,
  noFlags: false,
};

export function sortValue(s: ScoredCompany, key: SortKey): number | null {
  switch (key) {
    case "final":
      return s.final;
    case "autoFinal":
      // 순위 밖(배당 미확인)은 점수가 있어도 맨 뒤로 보낸다
      return s.auto && s.auto.rank !== null ? s.auto.final : null;
    case "bothHigh":
      // 두 순위 중 **나쁜 쪽**으로 줄 세운다 — 한쪽만 좋은 종목이 앞에 오지 않는다. 내림차순에서 앞이 좋은 쪽이 되게 부호를 뒤집는다.
      return s.auto?.rank != null ? -Math.max(s.rank, s.auto.rank) : null;
    case "rankGap":
      return s.gap ? Math.abs(s.gap.rank) : null;
    case "penalty":
      return s.penalty;
    case "autoYield":
      return s.company.auto?.dividendYieldTrailing ?? null;
    case "autoPbr":
      return s.company.auto?.pbr ?? null;
    case "autoGrowth":
      return s.company.auto?.epsGrowthNext ?? null;
    case "autoMarketCap":
      return s.company.auto?.marketCapEok ?? null;
    case "noCutStreak":
      return s.company.dart?.dividend?.noCutStreak ?? null;
    case "roe5":
      return s.company.dart?.finance?.roe ?? null;
    case "weaknessCount":
      return s.company.dart || s.company.auto ? weaknesses(s.company).length : null;
    default:
      return s.company[key];
  }
}

export interface ExploreResult {
  rows: ScoredCompany[];
  total: number;
  /** minYield 때문에 판단할 수 없었던 종목 수(보였든 숨겼든) */
  unknownYield: number;
  /** includeUnknownYield=false로 숨긴 수 */
  hiddenUnknownYield: number;
}

export function explore(all: ScoredCompany[], f: ExploreFilter, sort: SortKey, desc = true): ExploreResult {
  const q = f.query.trim().toLowerCase();
  let unknownYield = 0;
  let hiddenUnknownYield = 0;
  const rows = all.filter((s) => {
    const c = s.company;
    if (q && !`${c.name} ${c.coreBusiness ?? ""}`.toLowerCase().includes(q)) return false;
    if (f.sectors.length && !f.sectors.includes(c.sector)) return false;
    if (f.verdicts.length && !f.verdicts.includes(s.verdict)) return false;
    if (f.reliabilities.length && !f.reliabilities.includes(s.reliability)) return false;
    if (f.minFinal !== null && s.final < f.minFinal) return false;
    if (f.noFlags && s.flags.length > 0) return false;
    if (f.onlyPicked && !s.picked) return false;
    if (f.noWeakness && weaknesses(c).length > 0) return false;
    if (f.minYield !== null) {
      if (c.dividendYield === null) {
        unknownYield++;
        if (!f.includeUnknownYield) {
          hiddenUnknownYield++;
          return false;
        }
      } else if (c.dividendYield < f.minYield) return false;
    }
    return true;
  });

  rows.sort((a, b) => {
    const va = sortValue(a, sort);
    const vb = sortValue(b, sort);
    if (va === null && vb === null) return a.rank - b.rank;
    if (va === null) return 1;
    if (vb === null) return -1;
    if (va === vb) return a.rank - b.rank;
    return desc ? vb - va : va - vb;
  });

  return { rows, total: all.length, unknownYield, hiddenUnknownYield };
}

/** 판정별 개수 — 화면 앞줄 요약 */
export function verdictCounts(all: ScoredCompany[]): Record<Verdict, number> {
  const out: Record<Verdict, number> = { "핵심 후보": 0, 통과: 0, 주의: 0, 제외: 0 };
  for (const s of all) out[s.verdict]++;
  return out;
}
