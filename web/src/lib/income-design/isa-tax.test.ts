/** 세율·한도는 법 조문에서 왔다(isa-tax.ts 머리). 값이 바뀌면 조문을 다시 본다. */
import { describe, expect, it } from "vitest";
import { ACCOUNT_RULES, afterTax, compareAccounts } from "./isa-tax";

const by = (k: string) => ACCOUNT_RULES.find((r) => r.kind === k)!;

describe("afterTax", () => {
  it("1억원 · 해마다 500만원 · 3년 — 계좌별 세금", () => {
    const t = Object.fromEntries(compareAccounts(1e8, 5e6, 3).map((a) => [a.rule.kind, Math.round(a.tax)]));
    // 1,500만 × 15.4% · (1,500만−200만) × 9.9% · (1,500만−400만) × 9.9% · 0
    expect(t).toEqual({ general: 2_310_000, isa200: 1_287_000, isa400: 1_089_000, productive: 0 });
  });
  it("비과세 한도는 해마다가 아니라 계약 전체에 한 번", () => {
    expect(afterTax(by("isa200"), 1e8, 1e6, 3).tax).toBeCloseTo(1e6 * 0.099);
    expect(afterTax(by("isa200"), 1e8, 1e6, 3).exemptUsedUpYears).toBe(2);
    expect(afterTax(by("isa400"), 1e8, 1e6, 3)).toMatchObject({ tax: 0, exemptUsedUpYears: null });
  });
  it("납입한도 초과 · 3년 전 해지 · 종합과세를 말한다", () => {
    expect(afterTax(by("isa200"), 1.5e8, 1e6, 3).notes[0]).toContain("1억원");
    expect(afterTax(by("productive"), 1.5e8, 1e6, 2).notes).toEqual([expect.stringContaining("추징")]);
    expect(afterTax(by("general"), 5e8, 2.1e7, 3).notes[0]).toContain("종합과세");
    expect(afterTax(by("general"), 5e8, 2e7, 3).notes).toEqual([]);
  });
});
