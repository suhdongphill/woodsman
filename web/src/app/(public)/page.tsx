import { Fragment, type ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdSlot } from "@/components/analytics/AdSlot";
import { JsonLd } from "@/components/seo/JsonLd";
import { SectionFrame } from "@/features/posts/ui/SectionFrame";
import { HeroSection } from "@/features/home/ui/HeroSection";
import { AccountStrip } from "@/features/home/ui/AccountStrip";
import { MacroSection } from "@/features/home/ui/MacroSection";
import { MacroStrip } from "@/features/home/ui/MacroStrip";
import { PrinciplesGrid } from "@/features/home/ui/PrinciplesGrid";
import { LatestInsights } from "@/features/home/ui/LatestInsights";
import { JournalAndReports } from "@/features/home/ui/JournalAndReports";
import { UpcomingCalendar } from "@/features/home/ui/UpcomingCalendar";
import { TideSection } from "@/features/home/ui/TideSection";
import { WavesSection } from "@/features/home/ui/WavesSection";
import { TideCommentary } from "@/features/home/ui/TideCommentary";
import { loadPublicCommentary } from "@/features/gcrm/commentary-repo";
import { HomeBriefing } from "@/features/briefing/ui/HomeBriefing";
import { loadPublishedBriefings } from "@/features/briefing/repository";
import { loadLatestNews } from "@/features/news/repository";
import { loadLatestAnalysis } from "@/features/analysis/repository";
import { liquidityCardView } from "@/lib/scores/summary";
import { loadStoredScores } from "@/features/scores/repository";
import { loadReadings } from "@/features/bubble/repository";
import { scoreBubble } from "@/lib/bubble/score";
import { BUBBLE_PUBLIC } from "@/lib/site-policy";
import { MODEL_VERSION } from "@/lib/scores/config";
import { LIQUIDITY_PARTS, buildTide } from "@/lib/scores/tide";
import { REGIME_CHIP_KEYS } from "@/lib/scores/regime-summary";
import { buildGcrmFrame } from "@/lib/gcrm/home-frame";
import { gcrmHomeSnapshots } from "@/features/gcrm/service";
import { CapitalRegimeFrame } from "@/features/home/ui/CapitalRegimeFrame";
import { visibleHomeBlocks, type HomeBlock } from "@/lib/home-layout";
import { HOME_BRIEFING_COUNT, homeBriefingDigest } from "@/lib/briefing/home-digest";
import { loadBlogEntries } from "@/features/blog/repository";
import { BlogShowcase } from "@/features/blog/ui/BlogShowcase";
import { popularEntries, visibleEntries } from "@/lib/blog/tistory";
import { summarizePerformance } from "@/lib/performance";
import { getSiteBasics } from "@/lib/site-settings";
import { viewerCanSee } from "@/features/members/access";
import { loadPublishedJournal, loadSnapshots } from "@/features/journal/repository";
import { loadBuckets } from "@/features/portfolio/buckets-repo";
import { loadMacroOverview } from "@/features/macro/service";
import { loadPublishedSummaries } from "@/features/reports/repository";
import { loadPublishedPosts, loadSectionPosts } from "@/features/posts/repository";
import { loadEvents } from "@/features/calendar/repository";
import { upcoming } from "@/lib/macro-calendar";
import { seoulDay } from "@/lib/kst";
import { websiteJsonLd } from "@/lib/seo";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-identity";

/**
 * 홈 — **조립만 한다.**
 *
 * 이 사이트는 서비스 가입을 파는 곳이 아니라 **읽는 곳**이다.
 * 그래서 가입 유도 퍼널을 두지 않고, 첫 화면이 **지금 무슨 바람이 부는지**로 열린다.
 *
 * ⚠ 2026-08-31(재편 완료): 전에 이 주석은 "첫 화면에서 바로 넣은 돈이 얼마가 됐는지를
 *    보여준다"고 적혀 있었다. **더는 사실이 아니다** — 계좌는 콘텐츠를 읽은 뒤의
 *    한 줄 띠이고, 상세는 `/portfolio`에 있다. 계좌는 입구가 아니라 **증거**다.
 *    (남의 계좌 평가액을 검색하는 사람은 없고, 1순위 목적은 블로그로 넘기는 것이다.)
 *
 * ⚠ 2026-08-30(Step 1): 이 파일은 400줄이었고 그 안에 **로드·조립·문구·판단**이 섞여 있었다.
 *    이제 블록은 `features/home/ui/*`, "무엇을 그릴지"는 `lib/home-layout.ts`(순수 함수)다.
 *    ⚠ **판단과 문구를 여기에 다시 넣지 않는다.** 넣는 순간 화면을 띄워야만 확인되는 규칙이
 *    다시 생긴다(CLAUDE.md §1).
 */

/**
 * ⚠ canonical은 **여기(홈)에만** 둔다. `app/layout.tsx`에 두면 그 값이 상속돼
 *    사이트의 **모든 페이지가 "/"를 정본이라고 말한다** — 나머지가 통째로 색인에서 빠진다.
 *    제목·설명과 달리 canonical은 물려받으면 안 되는 값이다.
 */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/** ⚠ 정적 생성 금지 — 기록을 올려도 홈이 안 바뀐다. */
export const dynamic = "force-dynamic";

/** 홈 「조류」가 읽는 점수 — GLS · 그 하위 계기 · 포털 물가 압력 점수 */
/**
 * 홈이 한 번에 읽어 오는 점수 키.
 * ⚠ 조류 카드와 Global Capital Regime 프레임이 **같은 행**을 나눠 쓴다(개발요구서 G1) —
 *   따로 읽으면 한 화면의 두 자리가 다른 숫자를 말한다. 그래서 여기서 합쳐 한 번만 읽는다.
 * ⚠ 아직 계산되지 않는 점수(`COMPUTED_SCORES`에 없는 것)도 넣는다 — 행이 없으면 「준비 중」으로 그려진다.
 */
const TIDE_KEYS = [
  ...new Set([
    "global_liquidity",
    ...LIQUIDITY_PARTS.map((p) => p.key),
    "engine_heat",
    ...REGIME_CHIP_KEYS,
  ]),
];

function daysBefore(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
}

export default async function HomePage() {
  const [
    snapshots,
    allJournal,
    basics,
    macro,
    latestPosts,
    homePosts,
    featuredReports,
    buckets,
    events,
    storedScores,
    bubbleReadings,
    latestNews,
    latestAnalysis,
    briefings,
  ] = await Promise.all([
    loadSnapshots(),
    loadPublishedJournal(),
    getSiteBasics(),
    loadMacroOverview(),
    loadPublishedPosts(6),
    loadSectionPosts("HOME", 4),
    loadPublishedSummaries(4),
    loadBuckets(),
    loadEvents(200),
    /**
     * 조류: 13주 전 비교에 필요한 만큼만 읽는다.
     * ⚠ 기준은 **오늘**이지만 비교는 **최신 평가일**에서 91일 전이다. 계산이 며칠 멈추면 110일로는 13주 전 행이 창 밖으로 빠졌다
     *   (2026-09-14 로컬 눈 확인에서 잡힘). 91 + 여유 7 + 멈춤 허용 한 달 = 130일.
     */
    loadStoredScores(TIDE_KEYS, daysBefore(seoulDay(new Date().toISOString()), 130), MODEL_VERSION),
    // ⚠ 버블은 공개할 때만 읽는다(`BUBBLE_PUBLIC`) — 안 쓰는 판정을 매 요청 읽지 않는다
    BUBBLE_PUBLIC ? loadReadings() : Promise.resolve(undefined),
    // 파도 — 숨기지 않은 최신 기사 6건
    loadLatestNews(6),
    // 유동성 카드 해석 팝업의 2부 — 가장 최근 「그날의 분석」
    loadLatestAnalysis(),
    // 오늘의 브리핑 — 최신 공개 1편. ⚠ 못 읽어도 홈 전체를 죽이지 않는다(로그를 남기고 블록만 뺀다)
    loadPublishedBriefings(HOME_BRIEFING_COUNT).catch((error) => {
      console.error("[home] 브리핑을 읽지 못했다 — 홈 「브리핑」 블록을 뺀다", error);
      return [];
    }),
  ]);
  /**
   * 블로그 글 목록 — ⚠ 보조 콘텐츠라 읽기 실패로 **홈 전체를 죽이지 않는다.** 대신 로그를 남기고 블록만 뺀다.
   * 「못 읽음」은 `/admin/blog`에서 드러난다(거기서는 삼키지 않는다).
   */
  const blogAll = visibleEntries(
    await loadBlogEntries().catch((error) => {
      console.error("[home] 블로그 글 목록을 읽지 못했다 — 홈 「블로그」 블록을 뺀다", error);
      return [];
    }),
  );
  // Global Capital Regime 줄 — ⚠ 2026-09-25부터 GCRM v2(운영자 결정). 조류 카드(v1)와 따로 읽는다.
  const [gcrm, journalOpen] = await Promise.all([gcrmHomeSnapshots(), viewerCanSee("journal")]);
  // 조류 해설(2026-11-14) — 승인된 것 · 최신 계산과 같은 기준일만. 못 읽으면 undefined(블록만 빠진다)
  const commentary = await loadPublicCommentary();

  const perf = summarizePerformance(snapshots);
  const tides = new Map(TIDE_KEYS.map((key) => [key, buildTide(storedScores, key, seoulDay(new Date().toISOString()))]));
  // Global Capital Regime 프레임 — ⚠ GCRM v2. 못 읽었으면 그리지 않는다(v1로 몰래 되돌아가지 않는다).
  const regimeFrame = gcrm
    ? buildGcrmFrame(gcrm.current, gcrm.earlier)
    : { show: false, chips: [], publishedCount: 0, totalCount: 0, collapsed: true, summary: "" };

  /**
   * 홈에 올릴 일정 — **2주 · 중요도 2 이상 · 최대 4건**.
   * ⚠ 이 규칙은 `lib/macro-calendar.upcoming()`이 쥐고 있다. 여기서 다시 거르지 않는다 —
   *   홈이 자기만의 기준을 갖기 시작하면 `/macro/calendar`와 말이 갈린다.
   * ⚠ 「평가가 밀린 일정」은 홈에 오지 않는다(관리자 화면의 것이다).
   */
  const today = seoulDay(new Date().toISOString());
  const homeEvents = upcoming(events, today, { days: 14, minImportance: 2, limit: 4 });
  const upcomingTotal = upcoming(events, today, {
    days: 14,
    minImportance: 2,
    limit: Number.MAX_SAFE_INTEGER,
  }).length;

  const briefingDigest = homeBriefingDigest(briefings, today);
  const blocks = visibleHomeBlocks({
    briefingCount: briefings.length,
    homePostCount: homePosts.length,
    upcomingEventCount: homeEvents.length,
    blogEntryCount: blogAll.length,
  });

  /**
   * ⚠ **순서는 `HOME_BLOCKS` 배열이 정한다. 여기서 나열하지 않는다.**
   *
   * 2026-08-30 사고: 전에는 이 파일이 블록을 **JSX로 나열**하고 배열은 "보일지 말지"만
   * 정했다. 그래서 배열 순서를 바꾸고 **테스트까지 통과했는데 화면은 그대로였다** —
   * 순서를 지킨다고 믿은 테스트가 실제로는 아무것도 지키지 않았다.
   * 지금은 아래 표에서 **꺼내 쓰기만** 하므로, 배열과 화면이 어긋날 수가 없다.
   */
  const rendered: Record<HomeBlock, ReactNode> = {
    hero: (
      // ⚠ 2026-11-14: 오늘의 바람 한 줄(macroLede)은 홈 히어로에서 뺐다 — 바로 아래 바람 띠가 맡는다(HeroSection 주석)
      <HeroSection heroTitle={basics.heroTitle} heroSubtitle={basics.heroSubtitle} />
    ),
    // ⚠ 2026-11-14(밤): GLOBAL CAPITAL REGIME(조류 축) 카드는 조류 블록으로 옮겼다 — 바람 띠는 지표만
    macroStrip: <MacroStrip indicators={macro.headlines} />,
    waves: <WavesSection news={latestNews} />,
    // ⚠ 보일지는 visibleHomeBlocks(한 편이라도 있으면), 큰 카드를 올릴지는 homeBriefingDigest(최신이 3일 안)가 정했다
    dailyBriefing: briefingDigest ? <HomeBriefing digest={briefingDigest} /> : null,
    tide: (
      <TideSection
        tides={tides}
        bubble={bubbleReadings ? scoreBubble(bubbleReadings) : undefined}
        // ⚠ 금리 방향은 거시 개요가 한 번만 계산한 값을 그대로 넘긴다(/macro와 같은 숫자)
        rates={{
          futures: macro.fedFutures,
          futuresAsOf: macro.fedFuturesAsOf,
          futuresFetchedAt: macro.fedFuturesFetchedAt,
          futuresGap: macro.fedFuturesGap,
          hike: macro.fedHike,
          hikeAsOf: macro.fedHikeAsOf,
          hikeAsOfBy: macro.fedHikeAsOfBy,
          hikeLagging: macro.fedHikeLagging,
        }}
        // ⚠ 저장 행 → 한 줄 요약 · 계기 표는 lib/scores/summary.ts가 만든다(라우트는 조립만)
        liquidity={liquidityCardView(
          storedScores.filter((r) => r.scoreKey === "global_liquidity").at(-1),
          tides.get("global_liquidity")?.past4?.value,
        )}
        analysis={latestAnalysis}
        commentary={commentary ? <TideCommentary c={commentary} /> : undefined}
        frame={<CapitalRegimeFrame frame={regimeFrame} />}
      />
    ),
    blogShowcase: <BlogShowcase recent={blogAll.slice(0, 10)} popular={popularEntries(blogAll, 5)} total={blogAll.length} />,
    latestInsights: (
      <LatestInsights
        posts={latestPosts.filter((p) => p.type !== "NOTICE")}
        featuredTitle={basics.featuredTitle}
        featuredExcerpt={basics.featuredExcerpt}
      />
    ),
    /* 발행할 때마다 여기가 한 편씩 길어진다(features/posts/ui/SectionFrame). */
    homePosts: (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-14">
        <SectionFrame section="HOME" posts={homePosts} />
      </div>
    ),
    macro: <MacroSection macro={macro} />,
    upcomingCalendar: (
      <UpcomingCalendar events={homeEvents} today={today} total={upcomingTotal} />
    ),
    /* ⚠ 계좌는 콘텐츠를 읽은 **뒤에** 온다 — 입구가 아니라 증거다(2026-08-30, Step 2). */
    accountStrip: <AccountStrip perf={perf} buckets={buckets} dataMode={basics.dataMode} />,
    journalAndReports: (
      <JournalAndReports entries={allJournal.slice(0, 3)} reports={featuredReports} brief={!journalOpen} />
    ),
    principles: <PrinciplesGrid />,
  };

  return (
    <>
      {/*
        ⚠ 홈에 구조화 데이터가 **하나도 없었다**(2026-08-31, Step 5). 지표 묶음 화면은
        `Dataset`으로 자기를 밝히는데, 정작 "이 사이트가 무엇인가"는 검색·AI가 HTML로
        추측하고 있었다. 홈의 성격이 계좌에서 콘텐츠로 바뀐 마당에 가장 먼저 정정할 자리다.
      */}
      <JsonLd data={websiteJsonLd({ name: SITE_NAME, description: SITE_DESCRIPTION })} />

      {blocks.map((block) => (
        <Fragment key={block}>{rendered[block]}</Fragment>
      ))}

      {/* 광고 — 콘텐츠를 다 훑은 자리. 첫 화면은 광고 없이 콘텐츠로 시작한다. */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <AdSlot placement="content-bottom" />
      </div>

      {/* 광고·검색 심사에서도 첫 페이지에 고지가 보여야 한다 */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-14">
        <p className="text-[11px] leading-relaxed text-gray-600">
          ※ Woodsman의 모든 콘텐츠는 개인의 기록이자 정보 제공 목적이며, 투자 권유나 자문이
          아닙니다. 과거의 성과는 미래의 수익을 보장하지 않으며 투자 판단과 그 결과의 책임은
          투자자 본인에게 있습니다.{" "}
          <Link href="/disclaimer" className="text-gray-500 underline hover:text-gold-400">
            투자 판단 책임 고지
          </Link>
          {" · "}
          <Link href="/privacy" className="text-gray-500 underline hover:text-gold-400">
            개인정보 처리방침
          </Link>
        </p>
      </div>
    </>
  );
}
