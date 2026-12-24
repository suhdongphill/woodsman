/** D1 행 → 모델. ⚠ 가짜 기업이다. */
import { describe, expect, it } from "vitest";
import { assembleModel, type IncomeCandidateRow, type IncomeRunRow } from "./assemble";

const W = { dividend: 20, stability: 15, growth: 15, valuation: 15, valueUp: 15, liquidityGovernance: 10, flow: 10 };
const company = (name: string) => ({
  name, stockCode: null, sector: "금융지주", coreBusiness: null, marketCapEok: null, growth2027: null, dps: null,
  dividendYield: 0.05, totalShareholderYield: null, pbr: null, navDiscount: null, roe: null, stabilityNote: null,
  valueUpNote: null, riskNote: null, sourceUrl: null, asOfNote: null,
  scores: { dividend: 80, stability: 80, growth: 80, valuation: 80, valueUp: 80, liquidityGovernance: 80 },
  risk: { reliability: "보통", flowScore: 60 },
  auto: { price: 1000, dividendYieldTrailing: 0.04, errors: [] },
});
const run: IncomeRunRow = {
  id: "ir_2026-12-24_abcdef12", modelAsOf: "2026-12-24", sourceSha256: "a".repeat(64), collectedAt: "2026-12-24T14:00:00.000Z",
  weights: JSON.stringify(W), params: JSON.stringify({ penaltyCap: 12 }),
  meta: JSON.stringify({ sourceFile: "x.xlsx", autoFetchedAt: "2026-12-24T23:20:00", portfolios: [] }),
};
const rows: IncomeCandidateRow[] = [
  { stockCode: "000002", ord: 1, name: "나", sector: "금융지주", data: JSON.stringify(company("나")) },
  { stockCode: "000001", ord: 0, name: "가", sector: "금융지주", data: JSON.stringify(company("가")) },
];

describe("assembleModel", () => {
  it("ord 순서 · 종목코드 · 실행 메타를 붙인다", () => {
    const r = assembleModel(run, rows);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.model.companies.map((c) => [c.name, c.stockCode])).toEqual([["가", "000001"], ["나", "000002"]]);
    expect(r.model.meta.runId).toBe(run.id);
    expect(r.model.meta.autoFetchedAt).toBe("2026-12-24T23:20:00");
    expect(r.model.companies[0].auto?.dividendYieldTrailing).toBe(0.04);
  });
  it("⚠ 깨진 JSON은 빈 화면이 아니라 오류 목록", () => {
    const r = assembleModel({ ...run, weights: "{" }, [{ ...rows[0], data: "not json" }]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.length).toBe(2);
  });
  it("후보가 없으면 거절", () => {
    const r = assembleModel(run, []);
    expect(r.ok).toBe(false);
  });
});
