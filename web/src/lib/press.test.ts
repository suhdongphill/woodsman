import { describe, expect, it } from "vitest";
import { isHumanPress, isPressTarget, pressTargetFromHref, summarizePresses } from "./press";

const ORIGIN = "https://portfolio-solutions.net";

describe("누른 링크에서 대상 찾기", () => {
  it("우리 사이트의 /go/ 링크만 대상이 된다", () => {
    expect(pressTargetFromHref("/go/tistory", ORIGIN)).toBe("tistory");
    expect(pressTargetFromHref(`${ORIGIN}/go/blog-42`, ORIGIN)).toBe("blog-42");
    expect(pressTargetFromHref("/go/post-8-28-market-2026?x=1", ORIGIN)).toBe("post-8-28-market-2026");
  });

  it("⚠ 국내 티커의 앞 0과 BRK.B 같은 점이 살아 있다", () => {
    expect(pressTargetFromHref("/go/stock-005930", ORIGIN)).toBe("stock-005930");
    expect(pressTargetFromHref("/go/stock-BRK.B", ORIGIN)).toBe("stock-BRK.B");
  });

  it("다른 곳의 링크는 세지 않는다", () => {
    for (const h of ["https://evil.example/go/tistory", "/macro", "/go/", "/go/a/b", "javascript:void(0)", "http://["]) {
      expect(pressTargetFromHref(h, ORIGIN)).toBeNull();
    }
  });
});

describe("서버가 받는 대상 키", () => {
  it("모양이 다르면 거부한다", () => {
    expect(isPressTarget("blog-42")).toBe(true);
    for (const v of [null, 3, "", "../admin", "a b", "a/b", "x".repeat(200)]) expect(isPressTarget(v)).toBe(false);
  });
});

describe("사람이 누른 것인가", () => {
  it("왼쪽·가운데 단추만 센다", () => {
    expect(isHumanPress({ isTrusted: true, button: 0 }, false)).toBe(true);
    expect(isHumanPress({ isTrusted: true, button: 1 }, false)).toBe(true);
    expect(isHumanPress({ isTrusted: true, button: 2 }, false)).toBe(false);
  });

  it("⚠ 스크립트가 만든 이벤트와 자동화 브라우저는 세지 않는다", () => {
    expect(isHumanPress({ isTrusted: false, button: 0 }, false)).toBe(false);
    expect(isHumanPress({ isTrusted: true, button: 0 }, true)).toBe(false);
  });
});

describe("대시보드 합계 — 2026-12-27부터 새로 센다", () => {
  it("⚠ 그 전 날짜는 줄에도 합계에도 들어가지 않는다", () => {
    const s = summarizePresses([{ date: "2026-12-26", press: 9 }, { date: "2026-12-27", press: 2 }], "2026-12-28");
    expect(s).toEqual({ today: 0, week: 2, total: 2, recent: [{ date: "2026-12-28", press: 0 }, { date: "2026-12-27", press: 2 }] });
  });

  it("최근 7일만 줄로 보이고 누적은 전부 센다", () => {
    const s = summarizePresses([{ date: "2026-12-27", press: 5 }, { date: "2027-01-10", press: 1 }], "2027-01-10");
    expect(s.recent).toHaveLength(7);
    expect(s).toMatchObject({ today: 1, week: 1, total: 6 });
  });
});
