/**
 * 배당주 인컴 설계 — 관심 표시(S4 · 2026-12-25). 순수 함수.
 * ⚠ 관심은 종목코드에 붙는다(실행이 바뀌어도 남는다). 그래서 후보군에서 빠진 관심이 생길 수 있다 —
 *   조용히 사라지게 두지 않고 `orphanPicks`로 따로 보인다.
 */
export interface IncomePick {
  stockCode: string;
  name: string;
  pickedAt: string;
}

export function isStockCode(v: unknown): v is string {
  return typeof v === "string" && /^[0-9A-Z]{6}$/.test(v);
}

/** 관심으로 표시했지만 지금 후보군에 없는 종목 */
export function orphanPicks(picks: IncomePick[], companies: { stockCode: string | null }[]): IncomePick[] {
  const codes = new Set(companies.map((c) => c.stockCode));
  return picks.filter((p) => !codes.has(p.stockCode));
}

export type PickResult = { ok: true } | { ok: false; message: string };
