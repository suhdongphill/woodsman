/** 「이번 달 사용량」이 정말 이번 달의 것인가 — 2026-12-25 누적 사고의 회귀 방지. */
import { describe, expect, it } from "vitest";
import { ADD_USAGE_SQL } from "./usage-sql";
import { parseGlobalCap, usageMonth, usedInMonth } from "./usage-month";

describe("usageMonth", () => {
  it("달의 경계는 KST다", () => {
    expect(usageMonth(new Date("2026-12-31T14:59:59Z"))).toBe("2026-12");
    expect(usageMonth(new Date("2026-12-31T15:00:00Z"))).toBe("2027-01");
  });
  it("⚠ 지난달 사용량은 이번 달 상한을 채우지 않는다", () => {
    const row = { tokensUsedThisMonth: 1_007_639, usageMonth: "2026-12" };
    expect(usedInMonth(row, "2026-12")).toBe(1_007_639);
    expect(usedInMonth(row, "2027-01")).toBe(0);
    expect(usedInMonth({ ...row, usageMonth: null }, "2026-12")).toBe(0);
  });
});

describe("누적 SQL", () => {
  it("⚠ 달을 보지 않고 더하기만 하는 문장으로 되돌아가지 않는다(실행 시험은 CHANGELOG 2026-12-25 (11))", () => {
    const sql = ADD_USAGE_SQL("AiConfig");
    expect(sql).toContain("CASE WHEN usageMonth = ? THEN tokensUsedThisMonth + ? ELSE ? END");
    expect(sql.match(/\?/g)).toHaveLength(5);
  });
});

describe("parseGlobalCap", () => {
  it("빈 값·음수·소수·글자는 거절한다 — 무제한을 허용하지 않는다", () => {
    for (const raw of ["", "  ", "-1", "1.5", "abc", "Infinity"]) expect(parseGlobalCap(raw).ok, raw).toBe(false);
    expect(parseGlobalCap("3000000")).toEqual({ ok: true, cap: 3_000_000 });
  });
});
