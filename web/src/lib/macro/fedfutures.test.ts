import { describe, expect, it } from "vitest";
import {
  cmeContractSymbol,
  contractMonthsToFetch,
  labelMatchesMonth,
  pointsForContract,
  daysInMonth,
  effectiveDate,
  fedFuturesGap,
  fedFuturesSentence,
  impliedFromFutures,
  impliedWithNext,
  monthsAfter,
  monthPrefix,
  resolveFrontContract,
} from "./fedfutures";

/**
 * ⚠ 실측값이다. 2026-09-13에 Yahoo `ZQ=F`를 직접 받아 확인했다.
 *   `shortName`은 **31자에서 잘려** `30 Day Federal Funds Futures,Oc`로 온다.
 *   시세일은 2026-09-11(금), 가격 96.14 → 10월물 내재 평균 3.86%.
 */
const YAHOO_2026_09_11 = {
  shortName: "30 Day Federal Funds Futures,Oc",
  quoteDate: "2026-09-11",
  /** 가격 96.14 → 내재 평균금리 3.86%(표시 변환 `price100`이 하는 일). */
  impliedAvg: 100 - 96.14,
};

/** 캘린더(`MacroEvent`)에 실제로 들어 있는 2026년 하반기 FOMC 결정일. */
const MEETINGS = ["2026-09-16", "2026-10-28", "2026-12-09"];

describe("계약월 읽기 — 이름표가 잘려 온다", () => {
  it("9월 시세의 근월물은 10월물이다", () => {
    const c = resolveFrontContract(YAHOO_2026_09_11.shortName, YAHOO_2026_09_11.quoteDate)!;
    expect(c.month).toBe("2026-10");
    expect(c.ambiguous).toBe(false);
  });

  it("이름표가 이번 달에 붙으면 이번 달로 읽는다", () => {
    const c = resolveFrontContract("30 Day Federal Funds Futures,Se", "2026-09-11")!;
    expect(c.month).toBe("2026-09");
    expect(c.ambiguous).toBe(false);
  });

  it("12월이면 다음 달은 이듬해 1월이다", () => {
    expect(resolveFrontContract("… ,Ja", "2026-12-20")!.month).toBe("2027-01");
  });

  /**
   * ⚠ 두 글자로 가릴 수 없는 달은 **6월 하나뿐**이다(Jun/Jul 둘 다 `Ju`).
   *   나머지 열한 달은 이번 달·다음 달의 앞 두 글자가 갈린다 — 그 사실 자체를 못으로 박는다.
   */
  it("앞 두 글자가 겹치는 달은 6월뿐이다", () => {
    const collide: number[] = [];
    for (let m = 1; m <= 12; m++) {
      const next = m === 12 ? 1 : m + 1;
      if (monthPrefix(m) === monthPrefix(next)) collide.push(m);
    }
    expect(collide).toEqual([6]);
  });

  it("6월은 못 가렸다고 말한다", () => {
    const c = resolveFrontContract("30 Day Federal Funds Futures,Ju", "2026-06-15")!;
    expect(c.month).toBe("2026-07");
    expect(c.ambiguous).toBe(true);
  });

  /** ⚠ 어느 후보에도 안 붙으면 추측하지 않는다 — `^MOVE`가 다른 상품이었던 일과 같은 종류다. */
  it("두 후보 어느 쪽도 아니면 아무것도 내지 않는다", () => {
    expect(resolveFrontContract("30 Day Federal Funds Futures,De", "2026-09-11")).toBeUndefined();
    expect(resolveFrontContract("이름표가 없다", "2026-09-11")).toBeUndefined();
    expect(resolveFrontContract("… ,Oc", "2026-9-11")).toBeUndefined();
  });
});

describe("보조 계산", () => {
  it("결정은 이튿날부터 적용된다", () => {
    expect(effectiveDate("2026-09-16")).toBe("2026-09-17");
    expect(effectiveDate("2026-10-31")).toBe("2026-11-01");
  });

  it("달의 날수", () => {
    expect(daysInMonth("2026-10")).toBe(31);
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
  });
});

describe("내재 금리 — 2026-09-11 실측", () => {
  const contract = resolveFrontContract(YAHOO_2026_09_11.shortName, YAHOO_2026_09_11.quoteDate)!;
  const r = impliedFromFutures({
    impliedAvg: YAHOO_2026_09_11.impliedAvg,
    contractMonth: contract.month,
    currentRate: 3.63,
    meetings: MEETINGS,
    quoteDate: YAHOO_2026_09_11.quoteDate,
  })!;

  it("100 − 가격이 그 달 평균 내재금리다", () => {
    expect(r.impliedAvg).toBeCloseTo(3.86, 3);
  });

  it("10월 전에 열리는 9/16 회의만 온전히 반영된다", () => {
    expect(r.reflected).toEqual(["2026-09-16"]);
    expect(r.singleMeeting).toBe(true);
  });

  /** 10/28 결정은 10/29부터 — 10월 31일 중 3일(29·30·31)에 걸린다. */
  it("계약월 안의 10/28 회의는 변화 없음으로 두고, 그 몫을 말한다", () => {
    expect(r.assumedFlat).toEqual(["2026-10-28"]);
    expect(r.assumedWeight).toBeCloseTo(3 / 31, 6);
  });

  it("현재 금리와의 차이를 25bp로 나눈 비중을 낸다", () => {
    expect(r.impliedChange).toBeCloseTo(0.23, 3);
    expect(r.hikeShare).toBeCloseTo(0.92, 3);
  });

  it("한 문장 요약에 가정이 같이 들어간다", () => {
    const s = fedFuturesSentence(r);
    expect(s).toContain("3.860%");
    expect(s).toContain("2026-09-16");
    expect(s).toContain("92%");
    expect(s).toContain("변화 없음으로 가정");
    expect(s).toContain("CME 페드워치가 아니라");
  });
});

describe("⚠ 안 내는 경우", () => {
  const contractMonth = "2026-10";

  it("현재 금리를 모르면 계산하지 않는다", () => {
    expect(
      impliedFromFutures({
        impliedAvg: 100 - 96.14,
        contractMonth,
        currentRate: undefined,
        meetings: MEETINGS,
        quoteDate: "2026-09-11",
      }),
    ).toBeUndefined();
  });

  /** ⚠ 캘린더가 비면 「모른다」가 맞는 답이다. 현재 금리를 되풀이해 보여주지 않는다. */
  it("붙는 회의가 하나도 없으면 계산하지 않는다", () => {
    expect(
      impliedFromFutures({
        impliedAvg: 100 - 96.14,
        contractMonth,
        currentRate: 3.63,
        meetings: [],
        quoteDate: "2026-09-11",
      }),
    ).toBeUndefined();
  });

  it("지난 회의는 이미 현재 금리에 들어 있으므로 세지 않는다", () => {
    const r = impliedFromFutures({
      impliedAvg: 100 - 96.14,
      contractMonth,
      currentRate: 3.63,
      meetings: ["2026-09-16", "2026-10-28"],
      quoteDate: "2026-09-20",
    })!;
    expect(r.reflected).toEqual([]);
    expect(r.assumedFlat).toEqual(["2026-10-28"]);
    expect(r.singleMeeting).toBe(false);
  });

  it("반영된 회의가 둘 이상이면 하나의 몫으로 나누지 않는다", () => {
    const r = impliedFromFutures({
      impliedAvg: 100 - 95.9,
      contractMonth: "2027-01",
      currentRate: 3.63,
      meetings: ["2026-10-28", "2026-12-09"],
      quoteDate: "2026-09-11",
    })!;
    expect(r.reflected).toEqual(["2026-10-28", "2026-12-09"]);
    expect(r.singleMeeting).toBe(false);
    expect(fedFuturesSentence(r)).toContain("나눌 수 없습니다");
  });

  it("인하 쪽도 같은 식으로 읽는다", () => {
    const r = impliedFromFutures({
      impliedAvg: 100 - 96.62,
      contractMonth,
      currentRate: 3.63,
      meetings: ["2026-09-16"],
      quoteDate: "2026-09-11",
    })!;
    expect(r.impliedChange).toBeCloseTo(-0.25, 3);
    expect(r.hikeShare).toBeCloseTo(-1, 3);
    expect(fedFuturesSentence(r)).toContain("인하");
  });
});

/**
 * ⭐ 2026-10-31 — 계약월 안 회의를 날수 가중으로 푼다(볼트 `fedwatch.py` `implied_path`와 같은 식).
 * 11월 시세 → 12월물 · 12/9 회의(효력 12/10): 회의 전 9일 · 뒤 22일.
 */
describe("계약월 안 회의를 푸는 경우", () => {
  const DFF = 3.88;
  /** 회의 뒤 4.13%(+25bp)를 가정해 만든 평균 — (9·3.88 + 22·4.13) / 31 */
  const avg = (9 * DFF + 22 * 4.13) / 31;
  const r = impliedFromFutures({
    impliedAvg: avg,
    contractMonth: "2026-12",
    currentRate: DFF,
    meetings: MEETINGS,
    quoteDate: "2026-11-02",
  })!;

  it("회의 뒤 금리를 거꾸로 푼다", () => {
    expect(r.solved).toEqual({ meeting: "2026-12-09", daysBefore: 9, daysAfter: 22 });
    expect(r.rateAfter).toBeCloseTo(4.13, 6);
    expect(r.hikeShare).toBeCloseTo(1, 6);
  });

  it("그 회의의 몫이라고 말하고, 「변화 없음」 가정은 남기지 않는다", () => {
    expect(r.singleMeeting).toBe(true);
    expect(r.meeting).toBe("2026-12-09");
    expect(r.assumedFlat).toEqual([]);
    expect(r.assumedWeight).toBe(0);
    const s = fedFuturesSentence(r);
    expect(s).toContain("회의 전 9일");
    expect(s).toContain("4.13%");
    expect(s).toContain("100%");
    expect(s).not.toContain("변화 없음");
  });

  /** ⚠ 1/27 회의(효력 1/28)는 회의 뒤가 4일 — 가격 잡음이 31/4배가 된다. 풀지 않고 가정을 보인다. */
  it("⚠ 월말 회의는 풀지 않는다", () => {
    const late = impliedFromFutures({
      impliedAvg: 3.9,
      contractMonth: "2027-01",
      currentRate: DFF,
      meetings: ["2027-01-27"],
      quoteDate: "2026-12-15",
    })!;
    expect(late.solved).toBeUndefined();
    expect(late.assumedFlat).toEqual(["2027-01-27"]);
    expect(late.rateAfter).toBe(3.9);
  });

  /** ⚠ 계약월 전에 다른 회의가 있으면 회의 전 금리를 모른다 — 미지수가 둘이다. */
  it("⚠ 앞에 반영된 회의가 있으면 풀지 않는다", () => {
    const before = impliedFromFutures({
      impliedAvg: YAHOO_2026_09_11.impliedAvg,
      contractMonth: "2026-10",
      currentRate: 3.63,
      meetings: ["2026-09-16", "2026-10-14"],
      quoteDate: "2026-09-11",
    })!;
    expect(before.solved).toBeUndefined();
    expect(before.meeting).toBe("2026-09-16");
  });
});

/** ⭐ 2026-10-31 — 「수집 전」 하나로 뭉쳐 보이던 네 경우를 가른다. */
describe("계산을 못 낸 이유", () => {
  const base = { impliedAvg: 3.9, contractMonth: "2026-11", currentRate: 3.88, quoteDate: "2026-10-30" };

  it("시세가 없으면 정말 수집 전이다", () => {
    expect(fedFuturesGap({ meetings: MEETINGS }).reason).toBe("no-quote");
    expect(fedFuturesGap({ ...base, impliedAvg: Number.NaN, meetings: MEETINGS }).reason).toBe("no-quote");
  });

  it("시세는 있고 실효금리가 없으면 그렇게 말한다", () => {
    expect(fedFuturesGap({ ...base, currentRate: undefined, meetings: MEETINGS }).reason).toBe("no-rate");
  });

  it("FOMC 일정이 비면 일정 탓이다", () => {
    expect(fedFuturesGap({ ...base, meetings: [] }).reason).toBe("no-calendar");
  });

  /** 2026-10-31 운영 실제: 10/30 시세 → 11월물, 10/28은 지났고 다음 12/9는 12월물 — 11월 시세부터. */
  it("이 계약에 걸리는 회의가 없으면 다음 회의와 계산이 시작되는 달을 말한다", () => {
    expect(impliedFromFutures({ ...base, meetings: MEETINGS })).toBeUndefined();
    expect(fedFuturesGap({ ...base, meetings: MEETINGS })).toEqual({
      reason: "no-meeting",
      ...base,
      nextMeeting: "2026-12-09",
      nextContract: "2026-12",
      readyFromMonth: "2026-11",
    });
  });

  it("다음 회의가 1월물에 걸리면 12월 시세부터다", () => {
    const g = fedFuturesGap({ ...base, quoteDate: "2026-12-10", contractMonth: "2027-01", meetings: ["2027-01-27"] });
    expect(g).toMatchObject({ nextContract: "2027-01", readyFromMonth: "2026-12" });
  });
});

describe("명시 계약 심볼 (2026-09-27 — ZQ=F가 여러 계약을 이어 붙인 계열이었다)", () => {
  it("CME 월 코드", () => {
    expect(cmeContractSymbol("ZQ", "2026-10")).toBe("ZQV26.CBT");
    expect(cmeContractSymbol("ZQ", "2026-11")).toBe("ZQX26.CBT");
    expect(cmeContractSymbol("ZQ", "2027-01")).toBe("ZQF27.CBT");
    expect(cmeContractSymbol("ZQ", "2026-06")).toBe("ZQM26.CBT");
    expect(() => cmeContractSymbol("ZQ", "2026-13")).toThrow();
  });

  it("받을 계약월 — 오늘의 다음 달 + 달이 막 바뀐 날의 지난 시세용", () => {
    expect(contractMonthsToFetch("2026-09-27")).toEqual(["2026-10"]);
    // 10/1 06:00 KST — 마지막 시세는 9/30이라 10월물도 필요하다
    expect(contractMonthsToFetch("2026-10-01")).toEqual(["2026-10", "2026-11"]);
    expect(contractMonthsToFetch("2026-12-31")).toEqual(["2027-01"]);
  });

  it("⚠ 저장 불변식 — 계약의 시세 중 「시세일의 다음 달 = 그 계약」인 날만", () => {
    const pts = [{ date: "2026-08-31" }, { date: "2026-09-01" }, { date: "2026-09-25" }, { date: "2026-10-01" }];
    expect(pointsForContract(pts, "2026-10").map((p) => p.date)).toEqual(["2026-09-01", "2026-09-25"]);
  });

  it("이름표가 심볼의 달과 맞는가 — 실측 이름표", () => {
    expect(labelMatchesMonth("30 Day Federal Funds Futures,Oc", "2026-10")).toBe(true);
    expect(labelMatchesMonth("30 Day Federal Funds Futures,No", "2026-10")).toBe(false);
    // 6월·7월은 둘 다 Ju — 심볼이 달을 정하므로 이름표는 모순만 없으면 된다
    expect(labelMatchesMonth("30 Day Federal Funds Futures,Ju", "2026-07")).toBe(true);
  });
});

/**
 * ⭐ 익월물로 받치기(2026-12-16). 숫자는 **실측**이다 — 12/16 Yahoo 종가 1월물 `ZQF27.CBT` 95.830 · 2월물 `ZQG27.CBT` 95.655,
 *   운영 DFF 4.14%, 캘린더 2027-01-27 회의(연준 FOMC 캘린더 원문). 근월물 계산은 12%, 익월물은 82%였다.
 */
describe("impliedWithNext — 월말 회의는 익월물로", () => {
  const MEETINGS_2027 = ["2026-12-09", "2027-01-27", "2027-03-17"];
  const front = { impliedAvg: 100 - 95.83, contractMonth: "2027-01", currentRate: 4.14, meetings: MEETINGS_2027, quoteDate: "2026-12-16" };
  const next = { impliedAvg: 100 - 95.655, contractMonth: "2027-02", quoteDate: "2026-12-16" };

  it("월 계산 — n달 뒤", () => {
    expect(monthsAfter("2026-12-16", 1)).toBe("2027-01");
    expect(monthsAfter("2026-12-16", 2)).toBe("2027-02");
    expect(monthsAfter("2026-11-30", 2)).toBe("2027-01");
    expect(monthsAfter("2027-01", 1)).toBe("2027-02");
    expect(contractMonthsToFetch("2026-12-16", 2)).toEqual(["2027-02"]);
    expect(pointsForContract([{ date: "2026-11-30" }, { date: "2026-12-16" }], "2027-02", 2).map((p) => p.date)).toEqual(["2026-12-16"]);
  });

  it("근월물만으로는 회의를 「변화 없음」으로 둔다(뒤 4일 < 5) — 12%", () => {
    const r = impliedFromFutures(front)!;
    expect(r.solved).toBeUndefined();
    expect(r.assumedFlat).toEqual(["2027-01-27"]);
    expect(Math.round(r.hikeShare * 100)).toBe(12);
  });

  it("⭐ 익월물이 있으면 그 회의가 온전히 반영된 2월물로 — 82%", () => {
    const r = impliedWithNext(front, next)!;
    expect(r.contractMonth).toBe("2027-02");
    expect(r.singleMeeting).toBe(true);
    expect(r.meeting).toBe("2027-01-27");
    expect(r.assumedFlat).toEqual([]);
    expect(r.fromNext).toEqual({ reason: "short-tail", frontMonth: "2027-01", daysAfter: 4 });
    expect(Math.round(r.hikeShare * 100)).toBe(82);
    expect(fedFuturesSentence(r)).toContain("2027-02물로 계산");
  });

  it("⚠ 시세일이 다르면 섞지 않는다 — 근월물 결과 그대로", () => {
    const r = impliedWithNext(front, { ...next, quoteDate: "2026-12-15" })!;
    expect(r.contractMonth).toBe("2027-01");
    expect(r.fromNext).toBeUndefined();
  });

  it("⚠ 익월물 계약월이 근월물 다음 달이 아니면 쓰지 않는다", () => {
    expect(impliedWithNext(front, { ...next, contractMonth: "2027-03" })!.fromNext).toBeUndefined();
  });

  it("⚠ 익월물 안에도 회의가 있으면 쓰지 않는다", () => {
    const r = impliedWithNext({ ...front, meetings: [...MEETINGS_2027, "2027-02-10"] }, next)!;
    expect(r.fromNext).toBeUndefined();
    expect(r.contractMonth).toBe("2027-01");
  });

  it("근월물로 풀 수 있으면(뒤 날수 ≥ 5) 익월물을 쓰지 않는다", () => {
    const r = impliedWithNext({ ...front, meetings: ["2027-01-20"] }, next)!;
    expect(r.solved?.meeting).toBe("2027-01-20");
    expect(r.fromNext).toBeUndefined();
  });

  it("익월물이 없으면 근월물 결과(가정 포함) 그대로", () => {
    expect(impliedWithNext(front)!.assumedFlat).toEqual(["2027-01-27"]);
  });
});

/**
 * ⭐ 근월물에 회의가 없는 달(2026-12-16 · 2번째 조각). 숫자는 **가상**이다(1/28 시세는 아직 없다) — 식만 본다.
 *   1/27 회의 뒤 1/28 시세: 근월물 = 2월물(회의 없음), 익월물 = 3월물(3/17 회의 · 효력 3/18 · 전 17일 / 뒤 14일).
 */
describe("impliedWithNext — 회의 없는 달은 익월물에서 다음 회의를", () => {
  const MEETINGS_2027 = ["2027-01-27", "2027-03-17", "2027-04-28"];
  const front = { impliedAvg: 4.4, contractMonth: "2027-02", currentRate: 4.39, meetings: MEETINGS_2027, quoteDate: "2027-01-28" };
  const next = { impliedAvg: 4.5, contractMonth: "2027-03", quoteDate: "2027-01-28" };

  it("근월물만으로는 낼 것이 없다(no-meeting)", () => {
    expect(impliedFromFutures(front)).toBeUndefined();
    expect(fedFuturesGap(front).reason).toBe("no-meeting");
  });

  it("⭐ 익월물(3월물) 안 3/17 회의를 지금 금리로 풀어 낸다", () => {
    const r = impliedWithNext(front, next)!;
    expect(r.contractMonth).toBe("2027-03");
    expect(r.solved).toEqual({ meeting: "2027-03-17", daysBefore: 17, daysAfter: 14 });
    expect(r.meeting).toBe("2027-03-17");
    expect(r.fromNext).toEqual({ reason: "no-meeting", frontMonth: "2027-02" });
    // (4.5×31 − 17×4.39) / 14 = 4.6336 → +0.2436 → 97%
    expect(r.rateAfter).toBeCloseTo(4.6336, 3);
    expect(Math.round(r.hikeShare * 100)).toBe(97);
    expect(fedFuturesSentence(r)).toContain("2027-02물 계약월에는 회의가 없어");
  });

  it("⚠ 익월물 안 회의도 월말(뒤 < 5일)이면 내지 않는다", () => {
    expect(impliedWithNext({ ...front, meetings: ["2027-01-27", "2027-03-29"] }, next)).toBeUndefined();
  });

  it("⚠ 익월물 안 회의가 둘이면 내지 않는다", () => {
    expect(impliedWithNext({ ...front, meetings: ["2027-01-27", "2027-03-03", "2027-03-17"] }, next)).toBeUndefined();
  });

  it("⚠ 시세일이 다르거나 계약월이 어긋나면 내지 않는다", () => {
    expect(impliedWithNext(front, { ...next, quoteDate: "2027-01-27" })).toBeUndefined();
    expect(impliedWithNext(front, { ...next, contractMonth: "2027-04" })).toBeUndefined();
  });

  it("⚠ 현재 금리가 없으면 내지 않는다", () => {
    expect(impliedWithNext({ ...front, currentRate: undefined }, next)).toBeUndefined();
  });
});
