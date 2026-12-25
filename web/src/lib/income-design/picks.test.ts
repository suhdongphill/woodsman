import { describe, expect, it } from "vitest";
import { isStockCode, orphanPicks } from "./picks";

describe("관심 표시", () => {
  it("종목코드 6자리만 받는다", () => {
    expect(["105560", "0126Z0"].every(isStockCode)).toBe(true);
    expect(["", "10556", "1055600", "10556'", null, 105560].some(isStockCode)).toBe(false);
  });
  it("후보군에서 빠진 관심을 따로 낸다", () => {
    const p = (stockCode: string) => ({ stockCode, name: stockCode, pickedAt: "" });
    expect(orphanPicks([p("000001"), p("000002")], [{ stockCode: "000001" }, { stockCode: null }])).toEqual([p("000002")]);
  });
});
