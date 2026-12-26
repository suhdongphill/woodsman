/** ⚠ 가짜 기업이다. 비율은 경계를 시험하려고 정했다. */
import { describe, expect, it } from "vitest";
import { autoScoreAll } from "./auto-score";
import { capitalLines, capitalShortfall } from "./bank-capital";
import type { BankCapital, Company, ModelParams, Weights } from "./types";
import { uncheckedConditions } from "./weakness";

const cap = (o: Partial<BankCapital> = {}): BankCapital => ({
  asOf: "2026-09", provisional: true, cet1: 0.13, tier1: 0.14, total: 0.15, reqCet1: 0.09, reqTier1: 0.105, reqTotal: 0.125,
  publishedAt: "2026-11-30", src: "금융감독원", url: "https://example.com", ...o,
});
const co = (name: string, o: object = {}) =>
  ({ name, sector: "금융지주", auto: { dividendYieldTrailing: 0.04, pbr: 0.5 }, dart: null, ...o }) as unknown as Company;
const nonbank = (capital: number | null) => co("비은행", { dart: { bank: { kind: "nonbank", capital, cet1: null, npl: null } } });

describe("capitalShortfall", () => {
  it("요구 수준과 같으면 지킨 것이고, 하나라도 못 미치면 그 비율을 말한다", () => {
    expect(capitalShortfall(co("가", { bankCapital: cap({ cet1: 0.09 }) }))).toBeNull();
    const s = capitalShortfall(co("나", { bankCapital: cap({ total: 0.1249 }) }));
    expect(s).toContain("총자본비율 12.49%(요구 12.50%)");
    expect(s).not.toContain("보통주자본비율");
  });
  it("비은행 지주는 필요자본 대비 100%", () => {
    expect(capitalShortfall(nonbank(1))).toBeNull();
    expect(capitalShortfall(nonbank(0.99))).toContain("요구 100.00%");
  });
  it("자료가 없으면 못 지킨 것이 아니다 · 다른 업종은 대상이 아니다", () => {
    expect(capitalShortfall(co("다"))).toBeNull();
    expect(capitalShortfall(nonbank(null))).toBeNull();
    expect(capitalLines(co("라", { sector: "대형 일반지주", bankCapital: cap({ cet1: 0.01 }) }))).toEqual([]);
  });
});

describe("자동 점수 v2", () => {
  const opt = {
    weights: { dividend: 20, stability: 15, growth: 15, valuation: 15, valueUp: 15, liquidityGovernance: 10, flow: 10 } as Weights,
    params: { penaltyCap: 4 } as unknown as ModelParams,
  };
  it("못 지킨 곳만 순위에서 빠지고, 지킨 곳의 점수는 여유가 커도 그대로다", () => {
    const run = (a: BankCapital | null, b: BankCapital | null) =>
      autoScoreAll([co("가", { bankCapital: a }), co("나", { bankCapital: b, auto: { dividendYieldTrailing: 0.02, pbr: 0.9 } })], opt);
    const none = run(null, null);
    const ok = run(cap(), cap({ cet1: 0.2, total: 0.25 }));
    expect(["가", "나"].map((n) => [ok.get(n)!.final, ok.get(n)!.rank])).toEqual(["가", "나"].map((n) => [none.get(n)!.final, none.get(n)!.rank]));
    const bad = run(cap({ cet1: 0.08 }), cap());
    expect(bad.get("가")).toMatchObject({ rank: null, unranked: expect.stringContaining("배당이 제한될 수 있음") });
    expect(bad.get("나")!.rank).toBe(1);
  });
  it("금감원 값이 있으면 보통주자본비율을 못 봤다고 말하지 않는다", () => {
    expect(uncheckedConditions(co("가", { bankCapital: cap() })).filter((x) => x.includes("자본비율"))).toEqual([]);
    expect(uncheckedConditions(co("가"))).toContain("보통주자본비율(그룹)");
  });
});
