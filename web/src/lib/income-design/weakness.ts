/**
 * 배당주 인컴 모델 — 약점 모으기(2026-12-25 · 설계서 §4-1 ②의 첫 조각).
 * 「좋아 보이는 이유」보다 「사면 안 되는 이유」를 먼저 보인다 — 배당주의 큰 손실은 배당 축소·가치 함정에서 온다.
 *
 * ⚠ 여기에는 **사실 조건만** 둔다(지어낸 임계값 금지 — 원칙 「근거 있는 자산 항해」):
 *   배당을 줄인 해가 있다 · 직전 분기 순손실 · 연간 순손실 · 배당성향 100% 초과(번 것보다 많이 줬다) ·
 *   내부자 순매도(90일) · 자기주식 처분 결정(12개월) · 외국인·기관 동반 순매도(20일 — 엑셀 규칙 flowVerdict와 같은 정의).
 *   차년 EPS가 줄어드는 전망(부호만 본다 · 추정치).
 *   「부채비율이 높다」처럼 기준값이 필요한 것은 근거를 찾은 뒤 규칙(S3)으로 올린다.
 * ⚠ 자료가 없으면 약점이 아니라 「모름」이다 — 여기서는 아무것도 내지 않고, 화면이 결측을 따로 보인다.
 */
import type { AutoScore } from "./auto-score";
import { SCORE_KEYS, type Company, type ScoreKey } from "./types";

export interface Weakness {
  key: string;
  label: string;
  detail: string;
  /** 출처와 기준 시점 */
  source: string;
}

const eok = (won: number) => `${Math.round(won / 1e8).toLocaleString()}억`;
/** 백만원 → 억. 반올림해 0이 되면 「−0억」 대신 「−0.5억 이내」 */
const flowEok = (m: number) => (Math.abs(m) < 50 ? "−0.5억 이내" : `${Math.round(m / 100).toLocaleString()}억`);
/** 20260814 → 2026-08-14. 모양이 다르면 그대로 */
const day = (v: string) => v.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");

export function weaknesses(c: Company): Weakness[] {
  const out: Weakness[] = [];
  const d = c.dart;
  const div = d?.dividend;
  if (div && div.cutYears.length) {
    out.push({
      key: "dividendCut",
      label: "배당을 줄인 해가 있다",
      detail: div.cutYears.map((y) => `${y}년 ${div.dps[String(y - 1)]?.toLocaleString()}→${div.dps[String(y)]?.toLocaleString()}원`).join(" · "),
      source: `DART 사업보고서 · ${div.fy}년까지`,
    });
  }
  if (div && div.payoutRatio !== null && div.payoutRatio > 1) {
    out.push({ key: "payoutOver100", label: "번 것보다 많이 배당했다", detail: `배당성향 ${(div.payoutRatio * 100).toFixed(0)}% (${div.fy}년)`, source: `DART 사업보고서 · ${div.fy}년` });
  }
  const lq = d?.lastQuarter;
  if (lq?.loss) {
    out.push({ key: "quarterLoss", label: "직전 분기 순손실", detail: `${lq.fy}년 ${lq.q}분기 ${eok(lq.netIncome)}`, source: `DART 분기 재무 · ${lq.fy}년 ${lq.q}분기` });
  }
  const fin = d?.finance;
  if (fin && fin.netIncome !== null && fin.netIncome < 0) {
    out.push({ key: "annualLoss", label: "연간 순손실", detail: `${fin.fy}년 ${eok(fin.netIncome)}(${fin.basis})`, source: `DART 사업보고서 · ${fin.fy}년` });
  }
  const ins = d?.insider90d;
  if (ins && ins.netShares < 0) {
    out.push({
      key: "insiderSell",
      label: "내부자 순매도(90일)",
      detail: `${Math.abs(ins.netShares).toLocaleString()}주 · 매도 보고 ${ins.sellReports}건 / 매수 ${ins.buyReports}건`,
      source: "DART 임원·주요주주 보고 · 수집일 기준 90일",
    });
  }
  const dis = d?.disclosures;
  if (dis && dis.disposal.length) {
    out.push({ key: "treasuryDisposal", label: "자기주식 처분 결정(12개월)", detail: dis.disposal.map(day).join(" · "), source: "DART 공시 · 수집일 기준 12개월" });
  }
  const f = c.auto?.flow20;
  if (f && f.foreignM !== null && f.instM !== null && f.foreignM < 0 && f.instM < 0) {
    out.push({
      key: "jointSelling",
      label: "외국인·기관 동반 순매도(20일)",
      detail: `외국인 ${flowEok(f.foreignM)} · 기관 ${flowEok(f.instM)}`,
      source: `수급 집계 · ${f.from && f.to ? `${f.from}~${f.to}` : "기간 미확인"}`,
    });
  }
  const g = c.auto?.epsGrowthNext ?? null;
  if (g !== null && g < 0) {
    out.push({
      key: "epsDown",
      label: "차년 이익 감소 전망(E)",
      detail: `주당순이익 ${(g * 100).toFixed(1)}%`,
      source: "증권사 추정 평균(와이즈리포트) · 실적이 아니라 추정치",
    });
  }
  return out;
}

/**
 * 위 조건 중 **자료가 없어 확인하지 못한 것**. 약점 0건이 「안전」으로 읽히지 않게 화면이 함께 보인다.
 */
export function uncheckedConditions(c: Company): string[] {
  const d = c.dart;
  const f = c.auto?.flow20;
  const out: string[] = [];
  if (!d?.dividend) out.push("배당 감액");
  if (d?.dividend?.payoutRatio == null) out.push("배당성향");
  if (!d?.lastQuarter) out.push("직전 분기 손익");
  if (d?.finance?.netIncome == null) out.push("연간 손익");
  if (!d?.insider90d) out.push("내부자 매매");
  if (!d?.disclosures) out.push("자기주식 처분");
  if (f?.foreignM == null || f.instM == null) out.push("외국인·기관 수급");
  if (c.auto?.epsGrowthNext == null) out.push("차년 이익 전망");
  if (c.sector === "금융지주") {
    const b = d?.bank;
    if (b?.capital == null && !c.bankCapital) out.push("자본비율");
    // 비은행 금융지주(증권·보험 중심)는 은행 지표의 대상이 아니다 — 「못 봤다」가 아니라 해당이 없다.
    if (b?.kind !== "nonbank") {
      if (b?.cet1 == null && !c.bankCapital) out.push("보통주자본비율(그룹)");
      if (b?.npl == null) out.push("부실채권 비율(그룹)");
    }
  }
  return out;
}

/**
 * 후보군 안에서 상대적으로 낮은 항목 — 중간(50)보다 아래인 것을 낮은 순으로 `limit`개.
 * ⚠ 50은 지어낸 경계가 아니라 백분위의 한가운데다. 그래도 「나쁘다」가 아니라 「이 후보군에서 뒤쪽」이라는 뜻이다.
 * ⚠ 주주환원처럼 백분위가 아니라 사실 비율인 항목도 있다 — 그때는 「절반 미만」이다. 결측 항목은 넣지 않는다.
 */
export function lowItems(a: AutoScore, limit = 3): { key: ScoreKey; score: number }[] {
  return SCORE_KEYS.flatMap((key) => {
    const score = a.items[key].score;
    return score !== null && score < 50 ? [{ key, score }] : [];
  })
    .sort((x, y) => x.score - y.score)
    .slice(0, limit);
}
