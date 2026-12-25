/**
 * 계좌별 세후 배당(S7 · 2026-12-25). 순수 함수.
 *
 * ## 근거 — 국가법령정보센터 원문(2026-12-25 확인)
 * - 일반 계좌: 배당 원천징수 14%(소득세법 제129조 ①2나) · 금융소득 2천만원 초과면 종합과세(제14조 ③6).
 * - ISA: 이자·배당 합계 200만/400만원까지 비과세, 초과분 9% 분리과세 · **계약 해지일에 한 번** 계산 ·
 *   3년 이상 · 총 납입 1억원(조세특례제한법 제91조의18).
 * - 생산적금융 ISA: 이자·배당 소득세 비과세 · 3년 이상 · 총 납입 2억원 · 2027-01-01 시행(같은 법 제91조의29).
 * - 지방소득세: 원천징수한 소득세의 10%(지방세법 제103조의13 ①) → 9.9% · 15.4%.
 *
 * ⚠ 배당만 센다. ISA의 손실 차감(제91조의18 ⑤)은 대상 손실이 시행령에 있어 넣지 않았다 — 손실이 있으면 세금은 이보다 적다.
 * ⚠ 받은 배당을 다시 투자하지 않고, 배당이 해마다 같다고 본다. 개인의 종합과세 세액은 계산하지 않는다(다른 소득에 달렸다).
 */
const LOCAL = 1.1;

export type AccountKind = "general" | "isa200" | "isa400" | "productive";

export interface AccountRule {
  kind: AccountKind;
  label: string;
  /** 비과세 한도(원) — 계약 기간 전체에 한 번. null = 한도 없음 */
  exempt: number | null;
  /** 한도를 넘은 몫의 세율(지방소득세 포함) */
  rate: number;
  /** 총 납입한도(원) */
  depositCap: number | null;
  minYears: number;
}

export const ACCOUNT_RULES: readonly AccountRule[] = [
  { kind: "general", label: "일반 계좌", exempt: 0, rate: 0.14 * LOCAL, depositCap: null, minYears: 0 },
  { kind: "isa200", label: "ISA 일반형", exempt: 2_000_000, rate: 0.09 * LOCAL, depositCap: 100_000_000, minYears: 3 },
  { kind: "isa400", label: "ISA 서민형", exempt: 4_000_000, rate: 0.09 * LOCAL, depositCap: 100_000_000, minYears: 3 },
  { kind: "productive", label: "생산적금융 ISA(2027년~)", exempt: null, rate: 0, depositCap: 200_000_000, minYears: 3 },
];

/** 금융소득 종합과세 기준(소득세법 제14조 ③6) */
export const COMPREHENSIVE_THRESHOLD = 20_000_000;

export interface AfterTax {
  rule: AccountRule;
  gross: number;
  tax: number;
  net: number;
  /** 비과세 한도를 다 쓰는 때(년). 한도가 없거나 기간 안에 닿지 않으면 null */
  exemptUsedUpYears: number | null;
  notes: string[];
}

export function afterTax(rule: AccountRule, investment: number, annualDividend: number, years: number): AfterTax {
  const gross = annualDividend * years;
  const taxable = rule.exempt === null ? 0 : Math.max(0, gross - rule.exempt);
  const tax = taxable * rule.rate;
  const notes: string[] = [];
  if (rule.depositCap !== null && investment > rule.depositCap)
    notes.push(`총 납입한도 ${rule.depositCap / 1e8}억원을 넘어 다 담을 수 없습니다`);
  if (years < rule.minYears) notes.push(`${rule.minYears}년 전에 해지하면 세금 혜택이 추징됩니다`);
  if (rule.kind === "general" && annualDividend > COMPREHENSIVE_THRESHOLD)
    notes.push("한 해 배당이 2천만원을 넘어 종합과세 대상입니다 — 세금이 더 늘 수 있습니다");
  const used = rule.exempt && annualDividend > 0 ? rule.exempt / annualDividend : null;
  return { rule, gross, tax, net: gross - tax, exemptUsedUpYears: used !== null && used < years ? used : null, notes };
}

export function compareAccounts(investment: number, annualDividend: number, years: number): AfterTax[] {
  return ACCOUNT_RULES.map((r) => afterTax(r, investment, annualDividend, years));
}
