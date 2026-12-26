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
 * - 연간 납입한도(2026-12-26 확인): 2천만원 × (1 + 가입 후 경과한 연수) − 누적 납입금액. 경과 연수는 기존 ISA 최대 4년,
 *   생산적금융 ISA 최대 9년(제91조의18 ③5 · 제91조의29 ②4나의 계산식 그림). ⚠ 해가 언제 바뀌는지(가입일/1월 1일)는 조문에 없다.
 * - 다른 계좌의 주식은 ISA로 옮길 수 없다(시행령 제93조의4 ⑤3) → 팔고 돈을 넣어 다시 사야 한다. 그 비용은 계산하지 않는다.
 *
 * ⚠ 배당만 센다. ISA의 손실 차감(제91조의18 ⑤)은 대상 손실이 시행령에 있어 넣지 않았다 — 손실이 있으면 세금은 이보다 적다.
 * ⚠ 받은 배당을 다시 투자하지 않고, 배당이 해마다 같다고 본다. 개인의 종합과세 세액은 계산하지 않는다(다른 소득에 달렸다).
 */
const LOCAL = 1.1;
/** 일반 계좌 배당 세율(지방소득세 포함) */
const GENERAL_RATE = 0.14 * LOCAL;
/** ISA에 해마다 새로 생기는 납입한도(원) */
const ANNUAL_DEPOSIT = 20_000_000;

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
  /** 연간 납입한도 계산에서 경과 연수의 상한 */
  maxCarryYears: number;
  minYears: number;
}

export const ACCOUNT_RULES: readonly AccountRule[] = [
  { kind: "general", label: "일반 계좌", exempt: 0, rate: GENERAL_RATE, depositCap: null, maxCarryYears: 0, minYears: 0 },
  { kind: "isa200", label: "ISA 일반형", exempt: 2_000_000, rate: 0.09 * LOCAL, depositCap: 100_000_000, maxCarryYears: 4, minYears: 3 },
  { kind: "isa400", label: "ISA 서민형", exempt: 4_000_000, rate: 0.09 * LOCAL, depositCap: 100_000_000, maxCarryYears: 4, minYears: 3 },
  { kind: "productive", label: "생산적금융 ISA(2027년~)", exempt: null, rate: 0, depositCap: 200_000_000, maxCarryYears: 9, minYears: 3 },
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
  /** 첫해에 이 계좌에 넣을 수 있는 돈(원) */
  firstYearDeposit: number;
  /** 투자금을 다 담는 해(1 = 첫해). 총 납입한도를 넘으면 null */
  filledInYear: number | null;
  notes: string[];
}

/** 이미 가진 ISA. 새로 열면 둘 다 0 */
export interface IsaStart {
  /** 가입 후 경과한 연수 */
  elapsedYears: number;
  /** 지금까지 넣은 돈(원) — 받은 배당은 넣은 돈이 아니다(시행령 제93조의4 ⑫) */
  paid: number;
}
export const NEW_ACCOUNT: IsaStart = { elapsedYears: 0, paid: 0 };

/** 지금부터 yearIndex년 뒤(0 = 올해)까지 이 계좌에 더 넣을 수 있는 돈의 합. 한도가 없으면 Infinity */
export function depositRoom(rule: AccountRule, yearIndex: number, start: IsaStart = NEW_ACCOUNT): number {
  if (rule.depositCap === null) return Infinity;
  const elapsed = Math.min(start.elapsedYears + yearIndex, rule.maxCarryYears);
  return Math.max(0, Math.min(rule.depositCap, ANNUAL_DEPOSIT * (1 + elapsed)) - start.paid);
}

/**
 * 해마다 한도만큼 계좌에 넣고, 아직 못 넣은 돈은 일반 계좌에 있다고 본다(그 몫의 배당은 15.4%).
 * 한도는 해가 바뀌자마자 채운다고 본다.
 */
export function afterTax(
  rule: AccountRule, investment: number, annualDividend: number, years: number, start: IsaStart = NEW_ACCOUNT,
): AfterTax {
  const gross = annualDividend * years;
  const share = (y: number) => (investment > 0 ? Math.min(1, depositRoom(rule, y, start) / investment) : 1);
  let inside = 0;
  let used: number | null = null;
  for (let y = 0; y < years; y++) {
    const add = annualDividend * share(y);
    if (used === null && rule.exempt && add > 0 && inside + add > rule.exempt) used = y + (rule.exempt - inside) / add;
    inside += add;
  }
  const taxable = rule.exempt === null ? 0 : Math.max(0, inside - rule.exempt);
  const tax = taxable * rule.rate + (gross - inside) * GENERAL_RATE;

  const firstYearDeposit = Math.min(investment, depositRoom(rule, 0, start));
  let filledInYear: number | null = null;
  for (let y = 0; y <= rule.maxCarryYears && filledInYear === null; y++)
    if (depositRoom(rule, y, start) >= investment) filledInYear = y + 1;

  const notes: string[] = [];
  if (rule.depositCap !== null && filledInYear === null) {
    const left = Math.max(0, rule.depositCap - start.paid);
    notes.push(`총 납입한도 ${rule.depositCap / 1e8}억원이라 ${Math.round(left / 1e4).toLocaleString("ko-KR")}만원까지만 ${start.paid > 0 ? "더 " : ""}담을 수 있습니다`);
  } else if (filledInYear !== null && filledInYear > 1) notes.push(`다 담는 것은 ${filledInYear}년째입니다`);
  if (start.elapsedYears + years < rule.minYears) notes.push(`${rule.minYears}년 전에 해지하면 세금 혜택이 추징됩니다`);
  if (annualDividend * (rule.kind === "general" ? 1 : 1 - share(0)) > COMPREHENSIVE_THRESHOLD)
    notes.push(
      rule.kind === "general"
        ? "한 해 배당이 2천만원을 넘어 종합과세 대상입니다 — 세금이 더 늘 수 있습니다"
        : "아직 못 옮긴 돈의 한 해 배당이 2천만원을 넘어 종합과세 대상입니다 — 세금이 더 늘 수 있습니다",
    );
  return { rule, gross, tax, net: gross - tax, exemptUsedUpYears: used, firstYearDeposit, filledInYear, notes };
}

/** 이미 가진 ISA의 연수·넣은 돈(isa)은 기존 ISA 두 줄에만 쓴다. 생산적금융 ISA는 2027년에 새로 여는 계좌다. */
export function compareAccounts(
  investment: number, annualDividend: number, years: number, isa: IsaStart = NEW_ACCOUNT,
): AfterTax[] {
  return ACCOUNT_RULES.map((r) =>
    afterTax(r, investment, annualDividend, years, r.kind === "isa200" || r.kind === "isa400" ? isa : NEW_ACCOUNT),
  );
}
