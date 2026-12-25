/**
 * sitemap은 **모르는 날짜를 지어내지 않는다.**
 *
 * ⚠ 전에는 정적 페이지 전부에 `lastModified: now`를 찍었다. 라우트가 `force-dynamic`이라
 *    요청할 때마다 모든 페이지가 「방금 수정됨」이라고 말했고, 그러면 검색엔진이
 *    **이 사이트의 lastmod를 통째로 무시한다** — 거짓말 하나가 진짜 신호까지 죽인다.
 */
import { describe, expect, it } from "vitest";
import { emptyListingRobots, latestOf, sitemapEntries } from "./sitemap";

const input = {
  posts: [
    { slug: "a", publishedAt: "2026-08-20" },
    { slug: "b", publishedAt: "2026-08-29" },
  ],
  reports: [{ ticker: "TSM", publishedAt: "2026-08-10" }],
  macroGroups: ["rates", "fx"],
  macroAsOf: "2026-08-31",
  communityEnabled: false,
  journalCount: 1,
  stocksListingCount: 1,
  incomeCount: 1,
};
const find = (entries: ReturnType<typeof sitemapEntries>, path: string) =>
  entries.find((e) => e.path === path)!;

describe("sitemapEntries", () => {
  it("⚠ 빈 목록(투자일지 0 · 보고서 0)은 사이트맵에 넣지 않는다 — 생기면 코드 수정 없이 다시 들어간다", () => {
    const empty = sitemapEntries({ ...input, journalCount: 0, stocksListingCount: 0, incomeCount: 0 });
    expect(empty.find((e) => e.path === "/income")).toBeUndefined();
    expect(find(sitemapEntries(input), "/income")).toBeDefined();
    expect(empty.find((e) => e.path === "/journal")).toBeUndefined();
    expect(empty.find((e) => e.path === "/stocks")).toBeUndefined();
    const filled = sitemapEntries(input);
    expect(find(filled, "/journal")).toBeDefined();
    expect(find(filled, "/stocks")).toBeDefined();
  });

  it("빈 목록의 robots는 noindex·follow, 항목이 있으면 기본값 — 결측은 빈 것으로 본다", () => {
    expect(emptyListingRobots(0)).toEqual({ index: false, follow: true });
    expect(emptyListingRobots(Number.NaN)).toEqual({ index: false, follow: true });
    expect(emptyListingRobots(3)).toBeUndefined();
  });

  it("공개된 브리핑만 넣고, 목록의 lastmod는 가장 최근 브리핑 날짜", () => {
    const entries = sitemapEntries({ ...input, briefings: ["2026-10-30", "2026-10-31"] });
    expect(find(entries, "/briefing").lastModified).toBe("2026-10-31");
    expect(find(entries, "/briefing/2026-10-30").lastModified).toBe("2026-10-30");
    expect(find(sitemapEntries(input), "/briefing").lastModified).toBeUndefined();
  });

  it("⚠ 언제 바뀌었는지 모르는 페이지에는 lastmod를 넣지 않는다", () => {
    const entries = sitemapEntries(input);
    for (const path of ["/portfolio", "/journal", "/about", "/privacy", "/disclaimer", "/macro/glossary"]) {
      expect(find(entries, path).lastModified, path).toBeUndefined();
    }
  });

  it("아는 페이지에는 **실제 근거가 되는 날짜**를 넣는다", () => {
    const entries = sitemapEntries(input);
    // 글 목록은 가장 최근 글의 발행일
    expect(find(entries, "/insights").lastModified).toBe("2026-08-29");
    // 종목 목록은 가장 최근 보고서
    expect(find(entries, "/stocks").lastModified).toBe("2026-08-10");
    // 지표 화면은 마지막 관측일
    expect(find(entries, "/macro").lastModified).toBe("2026-08-31");
    expect(find(entries, "/macro/rates").lastModified).toBe("2026-08-31");
    // 홈은 그 셋 중 가장 최근 — 홈이 셋을 다 싣는다
    expect(find(entries, "/").lastModified).toBe("2026-08-31");
  });

  it("⚠ 수집 전이면 지표 화면의 lastmod도 없다 — 오늘로 메우지 않는다", () => {
    const entries = sitemapEntries({ ...input, macroAsOf: undefined });
    expect(find(entries, "/macro").lastModified).toBeUndefined();
    // 홈은 글·보고서가 남아 있으므로 그중 최근을 쓴다.
    expect(find(entries, "/").lastModified).toBe("2026-08-29");
  });

  it("아무 근거도 없으면 홈에도 lastmod가 없다", () => {
    const entries = sitemapEntries({
      posts: [],
      reports: [],
      macroGroups: [],
      communityEnabled: false,
      journalCount: 0,
      stocksListingCount: 0, incomeCount: 0,
    });
    expect(find(entries, "/").lastModified).toBeUndefined();
  });

  it("닫힌 커뮤니티는 넣지 않는다 — 404를 색인 요청하지 않는다", () => {
    expect(sitemapEntries(input).some((e) => e.path === "/board")).toBe(false);
    expect(sitemapEntries({ ...input, communityEnabled: true }).some((e) => e.path === "/board")).toBe(
      true,
    );
  });

  it("latestOf는 전부 없으면 undefined를 준다", () => {
    expect(latestOf(null, undefined)).toBeUndefined();
    expect(latestOf("2026-01-01", null, "2026-08-31")).toBe("2026-08-31");
  });
});
