/** 공개 /income. ⚠ 가짜 기업이다. */
import { describe, expect, it } from "vitest";
import { buildIncomeView, parseAccountWeights } from "./income-view";
import type { Company } from "./types";

const co = (stockCode: string, y: number | null) =>
  ({ name: `회사${stockCode}`, stockCode, sector: "금융지주", scores: { dividend: 90 }, auto: { dividendYieldTrailing: y, priceAsOf: "2026-12-24", price: null } }) as unknown as Company;
const h = (code: string, weightPct: number) => ({ code, name: code, weightPct });
const row = (holdings: unknown, cashPct = 10) => ({ asOf: "2026-12-25 12:17", cashPct, holdings: JSON.stringify(holdings) });

describe("parseAccountWeights", () => {
  it("현금까지 더해 100이어야 믿는다", () => {
    expect(parseAccountWeights(row([h("000001", 90)]))).toHaveLength(1);
    expect(parseAccountWeights(row([h("000001", 50)]))).toBeNull();
    expect(parseAccountWeights(row([{ code: "000001", weightPct: 90 }]))).toBeNull();
    expect(parseAccountWeights({ asOf: "", cashPct: 0, holdings: "{깨짐" })).toBeNull();
  });
});

describe("buildIncomeView", () => {
  const view = buildIncomeView({
    asOf: "2026-12-25 12:17",
    holdings: [h("000001", 10), h("000002", 30), h("000003", 20), h("000009", 25), h("000004", 5)],
    companies: [co("000001", 0.02), co("000002", 0.06), co("000003", 0.05), co("000004", null)],
    publishedCodes: new Set(["000001", "000002", "000004", "000009"]),
    today: "2026-12-28",
  });
  it("후보군이 아니거나(000009) 공개로 켜지 않은(000003) 종목은 나오지 않는다", () => {
    expect(view.rows.map((r) => r.name)).toEqual(["회사000002", "회사000001", "회사000004"]);
    expect(JSON.stringify(view)).not.toContain("000003");
  });
  it("합 · 가중 수익률(모르는 것은 분모에서 뺀다) · 지난 날수", () => {
    expect(view.totalPct).toBe(45);
    expect(view.weightedYield).toBeCloseTo((0.06 * 30 + 0.02 * 10) / 40);
    expect(view).toMatchObject({ unknownYield: 1, daysOld: 3, asOf: "2026-12-25", priceAsOf: "2026-12-24" });
  });
  it("공개 화면에 나가는 칸은 넷뿐이다 — 점수·금액이 새지 않는다", () => {
    for (const r of view.rows) expect(Object.keys(r).sort()).toEqual(["dividendYield", "name", "sector", "weightPct"]);
  });
});
