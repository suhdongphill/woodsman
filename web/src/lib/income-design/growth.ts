/**
 * 배당주 인컴 설계 — 배당 성장 시나리오(엑셀 「배당성장_시나리오」 5~6행과 같은 식).
 *
 *   YOC(n)           = 초기수익률 × (1 + DPS성장률)^n
 *   10년 누적(100당)  = 100 × 초기수익률 × ((1+g)^10 − 1) / g   (g = 0이면 100 × 초기수익률 × 10)
 *   총수익률 근사     = 배당수익률 + DPS 성장률 + 자사주 소각 효과 + 밸류에이션 변화
 *
 * ⚠ 소각 효과가 DPS 성장에 이미 반영돼 있으면 이중 계산이다 — 엑셀 문구 그대로 경고로 돌려준다.
 * ⚠ 정책 수치(예: DPS 매년 10% 확대 계획)를 장기 성장률로 연장하지 않는다(엑셀 117행 주의).
 * 배당 재투자는 엑셀에 없다 — 재투자 시 「같은 수익률로 다시 산다」는 가정이 필요해 3번 조각에서 가정을 화면에 적고 넣는다.
 */

export interface GrowthAssumption {
  initialYield: number;
  dpsGrowth: number;
  buybackEffect?: number | null;
  valuationChange?: number | null;
  /** 사용자가 「소각 효과가 DPS 성장에 이미 들어 있다」고 표시했는지 */
  buybackInDpsGrowth?: boolean;
}

export function yieldOnCost(initialYield: number, dpsGrowth: number, years: number): number {
  return initialYield * Math.pow(1 + dpsGrowth, years);
}

/** n년 누적 배당(투자 100당). 첫해 배당 = 100 × 초기수익률. */
export function cumulativeDividendPer100(initialYield: number, dpsGrowth: number, years: number): number {
  if (dpsGrowth === 0) return 100 * initialYield * years;
  return (100 * initialYield * (Math.pow(1 + dpsGrowth, years) - 1)) / dpsGrowth;
}

export interface TotalReturnResult {
  value: number;
  doubleCountWarning: string | null;
}

export function approxTotalReturn(a: GrowthAssumption): TotalReturnResult {
  const b = a.buybackEffect ?? 0;
  const v = a.valuationChange ?? 0;
  const double = a.buybackInDpsGrowth === true && b !== 0;
  return {
    value: a.initialYield + a.dpsGrowth + (double ? 0 : b) + v,
    doubleCountWarning: double
      ? "소각 효과가 DPS 성장에 이미 반영돼 있다고 표시해, 소각 효과는 한 번만 넣었습니다(이중 계산 방지)."
      : null,
  };
}

/** 실질 YOC — 물가로 깎은 값. */
export function realYieldOnCost(initialYield: number, dpsGrowth: number, inflation: number, years: number): number {
  return yieldOnCost(initialYield, dpsGrowth, years) / Math.pow(1 + inflation, years);
}

/**
 * B의 YOC가 A를 처음 따라잡는 해(0~maxYears). 끝까지 못 따라잡으면 null.
 * 기본 예시(7%·0% vs 4%·5%)는 12년째 역전 — 엑셀 해석 문구 「약 12년 부근」.
 */
export function crossoverYear(
  a: { initialYield: number; dpsGrowth: number },
  b: { initialYield: number; dpsGrowth: number },
  maxYears = 50,
): number | null {
  for (let n = 0; n <= maxYears; n++)
    if (yieldOnCost(b.initialYield, b.dpsGrowth, n) >= yieldOnCost(a.initialYield, a.dpsGrowth, n)) return n;
  return null;
}
