/** 고르기 — ⚠ 가짜 기업이다. */
import { describe, expect, it } from "vitest";
import { allocate, dividendConcerns, itemCap, type BucketLimit, type PickItem } from "./pick-portfolio";
import type { Bucket, Company, ModelParams } from "./types";

const F: Bucket = "금융지주";
const L: Bucket = "대형 일반지주";
const item = (name: string, bucket: Bucket, value: number): PickItem => ({ name, bucket, value });

/** 10% 단위로 모든 조합을 세어 가장 큰 값을 찾는다 */
function best(items: PickItem[], limits: BucketLimit[], cap: number): number {
  let top = -Infinity;
  const go = (i: number, left: number, sum: number, used: Map<Bucket, number>) => {
    if (i === items.length) {
      if (left === 0 && limits.every((l) => (used.get(l.bucket) ?? 0) >= l.min && (used.get(l.bucket) ?? 0) <= l.max)) top = Math.max(top, sum);
      return;
    }
    for (let w = 0; w <= Math.min(cap, left); w += 10) {
      const u = new Map(used).set(items[i].bucket, (used.get(items[i].bucket) ?? 0) + w);
      go(i + 1, left - w, sum + w * items[i].value, u);
    }
  };
  go(0, 100, 0, new Map());
  return top;
}

describe("allocate", () => {
  it("모든 조합을 센 최적값과 같다", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let t = 0; t < 40; t++) {
      const items = Array.from({ length: 7 }, (_, i) => item(`가${i}`, i % 2 ? F : L, Math.round(rnd() * 100)));
      const limits = [{ bucket: F, min: 20 + 10 * (t % 3), max: 50 }, { bucket: L, min: 30, max: 70 }];
      const r = allocate(items, limits, 30);
      const got = r.holdings.reduce((a, h) => a + h.weightPct * items.find((i) => i.name === h.name)!.value, 0);
      expect(r.cashPct).toBe(0);
      expect(got).toBeCloseTo(best(items, limits, 30), 6);
    }
  });
  it("후보가 모자라면 규칙을 어기지 않고 현금으로 남기며 말한다", () => {
    const r = allocate([item("가", F, 5), item("나", L, 4)], [{ bucket: F, min: 40, max: 50 }, { bucket: L, min: 20, max: 60 }], 25);
    expect(r.holdings.map((h) => h.weightPct)).toEqual([25, 25]);
    expect(r.cashPct).toBe(50);
    expect(r.notes).toHaveLength(2);
  });
});

describe("규칙·거르기", () => {
  it("종목 상한은 최소 종목 수를 지키게 낮아진다", () => {
    expect(itemCap({ singleMax: 12, minCount: 12 } as ModelParams)).toBe(8.3);
    expect(itemCap({ singleMax: 8, minCount: 10 } as ModelParams)).toBe(8);
  });
  it("오래전 배당 축소는 빼지 않고, 자료가 없으면 걱정으로 세지 않는다", () => {
    const c = (dividend: unknown) => ({ dart: { dividend } }) as unknown as Company;
    expect(dividendConcerns({} as Company)).toEqual([]);
    expect(dividendConcerns(c({ fy: 2025, cutYears: [2020], payoutRatio: 0.4 }))).toEqual([]);
    expect(dividendConcerns(c({ fy: 2025, cutYears: [2025], payoutRatio: 1.2 }))).toEqual(["최근 배당 축소", "번 것보다 많이 배당"]);
  });
});
