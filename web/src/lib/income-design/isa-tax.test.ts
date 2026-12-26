/** 세율·한도는 법 조문에서 왔다(isa-tax.ts 머리). 값이 바뀌면 조문을 다시 본다. */
import { describe, expect, it } from "vitest";
import { ACCOUNT_RULES, afterTax, compareAccounts, depositRoom } from "./isa-tax";

const by = (k: string) => ACCOUNT_RULES.find((r) => r.kind === k)!;
/** 1억원까지 바로 담을 수 있는 상태(가입 4년 이상 · 넣은 돈 0) */
const OPEN = { elapsedYears: 4, paid: 0 };
const taxes = (a: ReturnType<typeof compareAccounts>) => Object.fromEntries(a.map((x) => [x.rule.kind, Math.round(x.tax)]));

describe("depositRoom — 2천만원 × (1 + 경과 연수) − 넣은 돈", () => {
  it("새 계좌는 첫해 2천만원, 해마다 2천만원씩 총한도까지", () => {
    expect([0, 1, 4, 9].map((y) => depositRoom(by("isa200"), y))).toEqual([2e7, 4e7, 1e8, 1e8]);
    expect([0, 4, 9, 12].map((y) => depositRoom(by("productive"), y))).toEqual([2e7, 1e8, 2e8, 2e8]);
  });
  it("못 쓴 한도는 넘어오고, 넣은 돈은 뺀다", () => {
    expect(depositRoom(by("isa200"), 0, { elapsedYears: 2, paid: 1e7 })).toBe(5e7);
    expect(depositRoom(by("isa200"), 0, { elapsedYears: 0, paid: 3e7 })).toBe(0);
    expect(depositRoom(by("general"), 0)).toBe(Infinity);
  });
});

describe("afterTax", () => {
  it("바로 다 담을 수 있으면 — 1억원 · 해마다 500만원 · 3년", () => {
    // 1,500만 × 15.4% · (1,500만−200만) × 9.9% · (1,500만−400만) × 9.9%
    expect(taxes(compareAccounts(1e8, 5e6, 3, OPEN))).toMatchObject({ general: 2_310_000, isa200: 1_287_000, isa400: 1_089_000 });
  });
  it("새로 열면 — 못 담은 몫은 일반 계좌 세금", () => {
    // 계좌 안 배당 100·200·300만 = 600만, 밖 900만 × 15.4% = 138.6만
    expect(taxes(compareAccounts(1e8, 5e6, 3))).toEqual({
      general: 2_310_000, isa200: 1_386_000 + 396_000, isa400: 1_386_000 + 198_000, productive: 1_386_000,
    });
    expect(afterTax(by("isa200"), 1e8, 5e6, 3)).toMatchObject({ firstYearDeposit: 2e7, filledInYear: 5, exemptUsedUpYears: 1.5 });
  });
  it("첫해 한도 안이면 모두 계좌 안", () => {
    expect(afterTax(by("productive"), 2e7, 1e6, 3)).toMatchObject({ tax: 0, filledInYear: 1, notes: [] });
  });
  it("비과세 한도는 해마다가 아니라 계약 전체에 한 번", () => {
    expect(afterTax(by("isa200"), 1e8, 1e6, 3, OPEN).tax).toBeCloseTo(1e6 * 0.099);
    expect(afterTax(by("isa200"), 1e8, 1e6, 3, OPEN).exemptUsedUpYears).toBe(2);
    expect(afterTax(by("isa400"), 1e8, 1e6, 3, OPEN)).toMatchObject({ tax: 0, exemptUsedUpYears: null });
  });
  it("총 납입한도 · 3년 전 해지 · 종합과세를 말한다", () => {
    expect(afterTax(by("isa200"), 1.5e8, 1e6, 3, OPEN)).toMatchObject({ filledInYear: null, notes: [expect.stringContaining("10,000만원까지만")] });
    expect(afterTax(by("productive"), 2e7, 1e6, 2).notes).toEqual([expect.stringContaining("추징")]);
    expect(afterTax(by("isa200"), 2e7, 1e6, 1, { elapsedYears: 2, paid: 0 }).notes).toEqual([]);
    expect(afterTax(by("general"), 5e8, 2.1e7, 3).notes[0]).toContain("종합과세");
    expect(afterTax(by("general"), 5e8, 2e7, 3).notes).toEqual([]);
    expect(afterTax(by("productive"), 2e8, 3e7, 3).notes.at(-1)).toContain("못 옮긴 돈");
  });
  it("투자금 0이면 0", () => {
    expect(afterTax(by("isa200"), 0, 0, 3)).toMatchObject({ tax: 0, net: 0, firstYearDeposit: 0 });
  });
});
