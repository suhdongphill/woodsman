/**
 * 금융지주 자본비율이 요구 수준을 지키는가(자동 채점 v2 · 2026-12-26 · 설계서 §3-2). 순수 함수.
 *
 * ## 점수가 아니라 조건이다
 * - 근거: 금융지주회사감독규정(시행 2026-10-02) 제25조 ① 1호 — 은행지주는 완충자본을 포함한 보통주·기본·총자본비율,
 *   그 밖의 금융지주는 필요자본에 대한 자기자본비율 100% 이상. 제25조 ⑤ — 은행지주가 못 지키면 배당과 자사주 매입이 제한된다.
 * - ⚠ 여유(%p)를 점수로 바꾸지 않는다. 7곳이 0.7%p 안에 모여 있어 재는 방법(%p·배수)만 바꿔도 순위가 뒤집힌다(12/26 모의 계산).
 * - ⚠ 요구 수준을 코드에 적지 않는다. 완충자본은 바뀐다 — 금감원 발표에 함께 적힌 값을 자료로 받는다.
 * - ⚠ 자료가 없으면 「모름」이다. 못 지킨 것으로 보지 않는다(`uncheckedConditions`가 말한다).
 */
import type { Company } from "./types";

/** 비은행 금융지주의 필요자본에 대한 자기자본비율 최저(감독규정 제25조 ① 1호 나목) */
export const NONBANK_CAPITAL_MIN = 1;

export interface CapitalLine {
  label: string;
  value: number;
  required: number;
}

/** 견줄 수 있는 비율들. 금융지주가 아니거나 자료가 없으면 빈 배열 */
export function capitalLines(c: Company): CapitalLine[] {
  if (c.sector !== "금융지주") return [];
  const b = c.bankCapital;
  if (b)
    return [
      { label: "보통주자본비율", value: b.cet1, required: b.reqCet1 },
      { label: "기본자본비율", value: b.tier1, required: b.reqTier1 },
      { label: "총자본비율", value: b.total, required: b.reqTotal },
    ];
  const d = c.dart?.bank;
  return d?.kind === "nonbank" && d.capital !== null
    ? [{ label: "필요자본 대비 자기자본비율", value: d.capital, required: NONBANK_CAPITAL_MIN }]
    : [];
}

/** 요구 수준에 못 미치면 그 까닭. 지키거나 자료가 없으면 null */
export function capitalShortfall(c: Company): string | null {
  const short = capitalLines(c).filter((l) => l.value < l.required);
  if (!short.length) return null;
  const p = (v: number) => `${(v * 100).toFixed(2)}%`;
  return `배당이 제한될 수 있음 — ${short.map((l) => `${l.label} ${p(l.value)}(요구 ${p(l.required)})`).join(" · ")}`;
}
