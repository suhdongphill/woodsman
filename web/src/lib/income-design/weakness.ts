/**
 * 배당주 인컴 모델 — 약점 모으기(2026-12-25 · 설계서 §4-1 ②의 첫 조각).
 * 「좋아 보이는 이유」보다 「사면 안 되는 이유」를 먼저 보인다 — 배당주의 큰 손실은 배당 축소·가치 함정에서 온다.
 *
 * ⚠ 여기에는 **사실 조건만** 둔다(지어낸 임계값 금지 — 원칙 「근거 있는 자산 항해」):
 *   배당을 줄인 해가 있다 · 직전 분기 순손실 · 연간 순손실 · 배당성향 100% 초과(번 것보다 많이 줬다) ·
 *   내부자 순매도(90일) · 자기주식 처분 결정(12개월) · 외국인·기관 동반 순매도(20일 — 엑셀 규칙 flowVerdict와 같은 정의).
 *   「부채비율이 높다」처럼 기준값이 필요한 것은 근거를 찾은 뒤 규칙(S3)으로 올린다.
 * ⚠ 자료가 없으면 약점이 아니라 「모름」이다 — 여기서는 아무것도 내지 않고, 화면이 결측을 따로 보인다.
 */
import type { Company } from "./types";

export interface Weakness {
  key: string;
  label: string;
  detail: string;
}

const eok = (won: number) => `${Math.round(won / 1e8).toLocaleString()}억`;

export function weaknesses(c: Company): Weakness[] {
  const out: Weakness[] = [];
  const d = c.dart;
  const div = d?.dividend;
  if (div && div.cutYears.length) {
    out.push({
      key: "dividendCut",
      label: "배당을 줄인 해가 있다",
      detail: div.cutYears.map((y) => `${y}년 ${div.dps[String(y - 1)]?.toLocaleString()}→${div.dps[String(y)]?.toLocaleString()}원`).join(" · "),
    });
  }
  if (div && div.payoutRatio !== null && div.payoutRatio > 1) {
    out.push({ key: "payoutOver100", label: "번 것보다 많이 배당했다", detail: `배당성향 ${(div.payoutRatio * 100).toFixed(0)}% (${div.fy}년)` });
  }
  const lq = d?.lastQuarter;
  if (lq?.loss) {
    out.push({ key: "quarterLoss", label: "직전 분기 순손실", detail: `${lq.fy}년 ${lq.q}분기 ${eok(lq.netIncome)}` });
  }
  const fin = d?.finance;
  if (fin && fin.netIncome !== null && fin.netIncome < 0) {
    out.push({ key: "annualLoss", label: "연간 순손실", detail: `${fin.fy}년 ${eok(fin.netIncome)}(${fin.basis})` });
  }
  const ins = d?.insider90d;
  if (ins && ins.netShares < 0) {
    out.push({
      key: "insiderSell",
      label: "내부자 순매도(90일)",
      detail: `${Math.abs(ins.netShares).toLocaleString()}주 · 매도 보고 ${ins.sellReports}건 / 매수 ${ins.buyReports}건`,
    });
  }
  const dis = d?.disclosures;
  if (dis && dis.disposal.length) {
    out.push({ key: "treasuryDisposal", label: "자기주식 처분 결정(12개월)", detail: dis.disposal.join(" · ") });
  }
  const f = c.auto?.flow20;
  if (f && f.foreignM !== null && f.instM !== null && f.foreignM < 0 && f.instM < 0) {
    out.push({
      key: "jointSelling",
      label: "외국인·기관 동반 순매도(20일)",
      detail: `외국인 ${Math.round(f.foreignM / 100).toLocaleString()}억 · 기관 ${Math.round(f.instM / 100).toLocaleString()}억`,
    });
  }
  return out;
}
