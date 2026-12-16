import { asOfStamp, formatKstStamp } from "@/lib/format";
import { COVERAGE_HINT, coverageText } from "@/lib/public-terms";
import Link from "next/link";
import type { ReactNode } from "react";
import type { BubbleScore } from "@/lib/bubble/score";
import type { LiquidityCardView } from "@/lib/scores/summary";
import { LiquidityDialog, type LiquidityAnalysis } from "./LiquidityDialog";
import type { FedFuturesGap, FedFuturesResult } from "@/lib/macro/fedfutures";
import { formatProbability, type FedHikeResult } from "@/lib/macro/fedhike";
import { inputLagLabel, type LaggingInput } from "@/lib/macro/input-lag";
import { fedFuturesCitation } from "@/lib/macro/fed-citation";
import { CopyCitation } from "./CopyCitation";
import {
  BUBBLE_GUIDE,
  RATE_GUIDE,
  LIQUIDITY_PARTS,
  TIDE_GUIDES,
  levelWord,
  type TideDirection,
  type TideGuide,
  type TideReading,
} from "@/lib/scores/tide";

/**
 * 홈 앞줄 「조류」 — 돈은 어느 쪽으로 흐르나.
 *
 * ## 운영자 원칙 ④ · ⑤ (개발요구서 v2, 2026-09-14)
 * - 유동성 · AI 버블 점수는 **앞줄에**, 「어떻게 보나 · 어떻게 판단하나」를 **펼치지 않아도 보이게** 붙인다.
 *   (지표가 뒤에 있으면 도움을 못 받는다 — 접어 두면 다시 뒤에 숨는다.)
 * - **조류 · 바람 · 파도를 섞지 않는다.** 이 블록은 몇 달 단위의 흐름만 말한다. 이번 주 움직임은 「지금 부는 바람」(`MacroStrip`)이다.
 *
 * ## ⚠ 지키는 것
 * - 발행 기준 미달이면 **숫자 대신 「판정 보류」와 커버리지**를 낸다. 0으로도, 계산값으로도 채우지 않는다.
 * - 값과 기준일은 항상 함께. 사흘 넘게 새 점수가 없으면 **묵었다**고 적는다.
 * - 과거 점수가 나중의 수정 자료로 다시 계산한 값이면 그렇다고 적는다.
 * - 방향은 **색만으로 말하지 않는다**(화살표 + 글자). 등락색(적/청)을 쓰지 않는다 — 좋고 나쁨이 아니라 흐름이다.
 * - 판단 문장은 조건형이다. 버블 카탈로그의 「비중 확대」 같은 대응 문구는 홈에 올리지 않는다.
 */

const ARROW: Record<TideDirection, string> = { up: "↑", down: "↓", flat: "→", unknown: "·" };

function directionText(dir: TideDirection, guide: Pick<TideGuide, "up" | "down">): string {
  if (dir === "up") return guide.up;
  if (dir === "down") return guide.down;
  if (dir === "flat") return "보합";
  return "비교할 과거 점수 없음";
}

function Guide({ how, judge }: { how: string; judge: string }) {
  return (
    <dl className="mt-3 space-y-1.5 border-t border-border/60 pt-3 text-[12px] leading-relaxed">
      <div>
        <dt className="inline font-semibold text-ink">어떻게 보나 </dt>
        <dd className="inline text-muted">{how}</dd>
      </div>
      <div>
        <dt className="inline font-semibold text-ink">어떻게 판단하나 </dt>
        <dd className="inline text-muted">{judge}</dd>
      </div>
    </dl>
  );
}

function ScoreCard({
  reading,
  guide,
  parts,
  href,
  extra,
}: {
  reading: TideReading;
  guide: TideGuide;
  /** 판정 보류일 때 보여 줄 하위 계기 */
  parts?: { label: string; reading: TideReading }[];
  href: string;
  /** 카드 아래 한 줄 요약 · 해석 팝업(유동성 카드만) */
  extra?: ReactNode;
}) {
  const latest = reading.latest;
  const published = latest && latest.value !== null && latest.state !== "DO_NOT_PUBLISH";
  const publishedParts = (parts ?? []).filter((p) => p.reading.latest?.value != null && p.reading.latest.state !== "DO_NOT_PUBLISH");

  return (
    <article className="flex flex-col rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <h3 className="text-[13px] font-semibold text-ink">
          {guide.title}
          {guide.model && (
            <span className="ml-1.5 rounded border border-border px-1 py-px align-middle text-[10px] font-normal text-ink-3">{guide.model}</span>
          )}
        </h3>
        {latest && (
          <span className="text-[10.5px] text-ink-3" title={COVERAGE_HINT}>
            {/* ⚠ 기준일·계산 시각은 GCRM 카드와 같은 형식(`asOfStamp`, 2026-09-27) · 공개 용어는 lib/public-terms */}
            {asOfStamp(latest.asOf, latest.computedAt)} · {coverageText(latest.coverage)}{latest.state === "LOW_CONFIDENCE" ? " · 낮은 신뢰" : ""}
          </span>
        )}
      </div>

      {!latest ? (
        <p className="mt-3 text-[13px] text-muted">첫 점수는 다음 자료 수집 뒤에 계산됩니다.</p>
      ) : published ? (
        <>
          <p className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold tabular-nums text-ink">{Math.round(latest.value!)}</span>
            <span className="text-[12px] text-muted">{levelWord(latest.value!)}</span>
          </p>
          <ul className="mt-2 space-y-0.5 text-[12px] text-ink">
            <li>
              <span aria-hidden>{ARROW[reading.dir4]} </span>4주 전 대비 {directionText(reading.dir4, guide)}
            </li>
            <li>
              <span aria-hidden>{ARROW[reading.dir13]} </span>13주 전 대비 {directionText(reading.dir13, guide)}
            </li>
          </ul>
        </>
      ) : (
        <>
          <p className="mt-2 text-[15px] font-semibold text-ink">판정 보류</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            채울 수 있는 계기가 {latest.coverage}%라 숫자를 내지 않습니다(60% 미만은 발행하지 않는 규칙).
          </p>
          {publishedParts.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-ink">
              {publishedParts.map((p) => (
                <li key={p.label}>
                  {p.label} <span className="font-semibold tabular-nums">{Math.round(p.reading.latest!.value!)}</span>
                  <span className="text-ink-3"> {ARROW[p.reading.dir4]}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {reading.stale && <p className="mt-2 text-[11px] text-gold-500">⚠ 사흘 넘게 새 점수가 없습니다 — 수집이 멈췄을 수 있습니다.</p>}
      {published && reading.pastRecomputed && (
        <p className="mt-1 text-[10.5px] text-ink-3">과거 점수는 지금의 (수정된) 자료로 다시 계산한 값입니다.</p>
      )}

      {extra}
      <Guide how={guide.how} judge={guide.judge} />
      <Link href={href} className="mt-3 text-[12px] text-gold-500 hover:text-gold-400">
        근거 자세히 보기 →
      </Link>
    </article>
  );
}

function BubbleCard({ score }: { score: BubbleScore }) {
  return (
    <article className="flex flex-col rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <h3 className="text-[13px] font-semibold text-ink">{BUBBLE_GUIDE.title}</h3>
        <span className="text-[10.5px] text-ink-3">
          {score.asOf.oldest ? `${score.asOf.oldest}~${score.asOf.newest} 채점` : "채점 기준일 없음"} · {score.coverage.scored}/
          {score.coverage.total}개
        </span>
      </div>
      {score.score === undefined ? (
        <p className="mt-3 text-[13px] text-muted">아직 채점한 지표가 없습니다.</p>
      ) : (
        <>
          <p className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold tabular-nums text-ink">{Math.round(score.score)}</span>
            {/* ⚠ 국면 이름만 — 카탈로그의 대응 문구(stance)는 홈에 올리지 않는다 */}
            <span className="text-[12px] text-muted">{score.band?.regime} 국면</span>
          </p>
          {/* ⚠ 버블 채점은 분기마다 덮어써서 과거 점수가 없다 — 방향을 지어내지 않는다 */}
          <p className="mt-2 text-[12px] text-ink-3">방향: 과거 채점 기록이 없어 아직 내지 않습니다.</p>
          {score.priorityFired && <p className="mt-1 text-[12px] font-semibold text-gold-500">⚠ {score.priorityText}</p>}
        </>
      )}
      <Guide how={BUBBLE_GUIDE.how} judge={BUBBLE_GUIDE.judge} />
      <Link href="/macro/bubble" className="mt-3 text-[12px] text-gold-500 hover:text-gold-400">
        채점 근거 보기 →
      </Link>
    </article>
  );
}

/** 선물 내재 · 준칙 — `loadMacroOverview`가 **한 번만** 계산한 결과를 그대로 받는다(홈에서 다시 계산하지 않는다). */
export type RateDirection = {
  futures?: FedFuturesResult;
  futuresAsOf?: string;
  /** 선물 값을 받은 시각(ISO) — 「수집」 표시·인용 문구(2026-11-15) */
  futuresFetchedAt?: string;
  /** `futures`가 없을 때 그 이유 — ⚠ 「수집 전」 하나로 뭉치지 않는다(2026-10-31) */
  futuresGap?: FedFuturesGap;
  hike?: FedHikeResult;
  hikeAsOf?: string;
  /** 그 기준일을 잡고 있는 투입 지표 이름(2026-11-24) — 「왜 이 날짜인가」 */
  hikeAsOfBy?: string[];
  /** 준칙 입력 가운데 늦었거나 없는 것 — 「입력 지연」 배지와 펼침(2026-11-15) */
  hikeLagging?: LaggingInput[];
};

/**
 * 선물 계산이 없을 때의 말. ⚠ 이유마다 다르게 — 시세가 있는데 「수집 전」이라고 하면 사실이 아니다.
 * 「회의 없음」은 고장이 아니라 달력의 결과다: 지난 회의는 이미 현재 금리에 있고, 다음 회의는 뒤 계약에 걸린다.
 */
function FuturesGapNote({ gap }: { gap?: FedFuturesGap }) {
  const text =
    !gap || gap.reason === "no-quote"
      ? "선물 시세가 다음 수집 뒤에 들어오면 계산됩니다."
      : gap.reason === "no-rate"
        ? "일간 실효금리(DFF)가 아직 없어 계산하지 않았습니다. 다음 수집 뒤에 계산됩니다."
        : gap.reason === "no-calendar"
          ? "FOMC 일정을 읽지 못해 계산하지 않았습니다."
          : gap.nextMeeting
            ? `이 계약에 걸리는 회의가 없습니다. 다음 회의 ${gap.nextMeeting}는 ${gap.nextContract} 계약에 걸려 ${gap.readyFromMonth} 시세부터 계산됩니다.`
            : "이 계약에 걸리는 회의가 없고, 일정에 다음 회의가 아직 없습니다.";
  return (
    <>
      <p className="mt-3 text-[13px] text-muted">{text}</p>
      {gap?.reason === "no-meeting" && (
        <p className="mt-1 text-[12px] text-ink">
          참고: 현재 {gap.currentRate.toFixed(2)}% · {gap.contractMonth} 평균 내재 {gap.impliedAvg.toFixed(2)}%
        </p>
      )}
    </>
  );
}

/**
 * 준칙 입력 지연(2026-11-15) — 침체 신호 카드와 같은 신선도 판정·같은 배지 색(▲ 호박 = 값이 낡음).
 * ⚠ 정상이면 아무것도 그리지 않는다. 늦은 입력은 이름·마지막 관측·사유를 적고, 값은 채우지 않는다.
 */
function InputLag({ lagging }: { lagging: LaggingInput[] }) {
  const label = inputLagLabel(lagging);
  if (!label) return null;
  return (
    <details className="mt-1.5 text-[11.5px]">
      <summary className="cursor-pointer list-none">
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-300">
          <span aria-hidden="true">▲</span>
          {label}
        </span>
        <span className="ml-1.5 text-ink-3">준칙 확률은 늦은 입력을 그대로 쓴 값입니다 — 어떤 입력인지 보기</span>
      </summary>
      <ul className="mt-1.5 space-y-1 text-ink-3">
        {lagging.map((l) => (
          <li key={l.key}>
            <span className="text-ink">{l.name}</span> · 마지막 관측 {l.asOf ?? "없음"} · {l.reason}
            {l.source === "MANUAL" ? " · 수동 입력 지표 — 관리자 화면에서 새 값을 넣어야 갱신됩니다" : ""}
          </li>
        ))}
      </ul>
    </details>
  );
}

function RateCard({ rates }: { rates: RateDirection }) {
  const f = rates.futures;
  const g = rates.futuresGap;
  const h = rates.hike;
  const dir = f && f.impliedChange >= 0 ? "인상" : "인하";
  /** ⚠ 1을 넘을 수 있다(인상 두 번이면 200%) — 자르지 않는다 */
  const share = f ? Math.abs(f.hikeShare) : 0;
  return (
    <article className="flex flex-col rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <h3 className="text-[13px] font-semibold text-ink">{RATE_GUIDE.title}</h3>
        <span className="text-[10.5px] text-ink-3">
          {f
            ? `선물 관측 ${rates.futuresAsOf ?? "?"} · ${f.contractMonth} 계약`
            : g && g.reason !== "no-quote"
              ? `${g.quoteDate} 선물 · ${g.contractMonth} 계약`
              : "시장 내재 값 수집 전"}
        </span>
      </div>

      {f ? (
        <>
          <p className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold tabular-nums text-ink">{(share * 100).toFixed(0)}%</span>
            <span className="text-[12px] text-muted">
              {f.singleMeeting ? `${f.meeting} 회의 · 25bp ${dir} 한 번 대비` : `${dir} 쪽 누적 · 25bp 한 번 대비`}
            </span>
          </p>
          <p className="mt-1 text-[12px] text-ink">
            {f.solved
              ? `시장이 거는 것: 현재 ${f.currentRate.toFixed(2)}% → 회의 뒤 ${f.rateAfter.toFixed(2)}% (계약월 평균 ${f.impliedAvg.toFixed(2)}%에서 풂)`
              : `시장이 거는 것: 현재 ${f.currentRate.toFixed(2)}% → 계약월 평균 ${f.impliedAvg.toFixed(2)}%`}
          </p>
          {/* ⭐ 관측일·수집 시각·인용 복사(2026-11-15) — 기준일이 다른 값(11/12 118% · 11/13 110%)이 글에 섞여 돌았다 */}
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-[10.5px] text-ink-3">
            <span>
              선물 관측 {rates.futuresAsOf ?? "?"}
              {formatKstStamp(rates.futuresFetchedAt) ? ` · 수집 ${formatKstStamp(rates.futuresFetchedAt)}` : ""}
            </span>
            {rates.futuresAsOf && (
              <CopyCitation
                text={fedFuturesCitation({
                  observedOn: rates.futuresAsOf,
                  contractMonth: f.contractMonth,
                  meeting: f.meeting,
                  singleMeeting: f.singleMeeting,
                  dir,
                  sharePct: Number((share * 100).toFixed(0)),
                  currentRate: f.currentRate,
                  rateAfter: f.solved ? f.rateAfter : undefined,
                  fetchedAt: rates.futuresFetchedAt,
                })}
              />
            )}
          </p>
          {/* ⭐ 2026-12-16 — 월말 회의는 근월물로 풀면 잡음이 커서 익월물로 계산했다(`impliedWithNext`) */}
          {f.fromNext && (
            <p className="mt-1 text-[10.5px] text-ink-3">
              {f.fromNext.reason === "short-tail"
                ? `${f.fromNext.frontMonth}물은 회의 뒤가 ${f.fromNext.daysAfter}일뿐이라, 회의가 온전히 반영된 ${f.contractMonth}물로 계산`
                : `${f.fromNext.frontMonth}물 계약월에는 회의가 없어, 다음 회의가 걸린 ${f.contractMonth}물로 계산`}
            </p>
          )}
          {f.assumedFlat.length > 0 && (
            <p className="mt-1 text-[10.5px] text-ink-3">
              ⚠ 계약월 안의 회의({f.assumedFlat.join(", ")})는 「변화 없음」으로 가정 — 날수의 {(f.assumedWeight * 100).toFixed(0)}%
            </p>
          )}
        </>
      ) : (
        <FuturesGapNote gap={g} />
      )}

      {h ? (
        <div className="mt-2 border-t border-border/60 pt-2">
          <p className="text-[12px] text-ink">
            준칙이 처방하는 것: 인상 {formatProbability(h.hike)} · 동결 {formatProbability(h.hold)} · 인하 {formatProbability(h.cut)}
            <span className="text-ink-3"> ({h.biasLabel}{rates.hikeAsOf
              ? rates.hikeAsOfBy?.length
                ? ` · 가장 오래된 입력: ${rates.hikeAsOfBy.join(", ")}, ${rates.hikeAsOf}`
                : ` · 가장 오래된 입력 ${rates.hikeAsOf}`
              : ""})</span>
          </p>
          <InputLag lagging={rates.hikeLagging ?? []} />
        </div>
      ) : (
        <p className="mt-2 border-t border-border/60 pt-2 text-[12px] text-muted">준칙 계산에 필요한 값(근원 PCE·목표 범위·실업률·직전 FOMC 결정)이 아직 없습니다.</p>
      )}

      <Guide how={RATE_GUIDE.how} judge={RATE_GUIDE.judge} />
      <Link href="/macro" className="mt-3 text-[12px] text-gold-500 hover:text-gold-400">
        계산식과 가정 보기 →
      </Link>
    </article>
  );
}

export function TideSection({
  tides,
  bubble,
  rates,
  liquidity,
  analysis,
  commentary,
  frame,
}: {
  tides: Map<string, TideReading>;
  /** ⚠ 없으면 버블 카드를 싣지 않는다 — 공개 여부는 `site-policy.ts` `BUBBLE_PUBLIC` */
  bubble?: BubbleScore;
  rates: RateDirection;
  /** 최신 GLS 저장 행에서 만든 한 줄 요약 · 계기 표(없으면 한 줄·팝업을 빼고 지어내지 않는다) */
  liquidity?: LiquidityCardView;
  /** 가장 최근 「그날의 분석」 */
  analysis?: LiquidityAnalysis | null;
  /** ⭐ 2026-11-14: 승인된 조류 해설(최신 계산과 같은 기준일일 때만) — 블록 맨 위. 없으면 그리지 않는다 */
  commentary?: ReactNode;
  /** ⭐ 2026-11-14(밤): GLOBAL CAPITAL REGIME 카드(조류 축) — 해설 아래 · 점수 카드 위. 전에는 바람 블록 안이었다 */
  frame?: ReactNode;
}) {
  const empty = (key: string): TideReading => tides.get(key) ?? { scoreKey: key, dir4: "unknown", dir13: "unknown", pastRecomputed: false, stale: false };
  return (
    <section aria-labelledby="tide-heading" className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
      <div className="mb-3">
        <h2 id="tide-heading" className="text-[13px] font-semibold tracking-tight text-ink">
          조류 — 돈은 어느 쪽으로 흐르나
        </h2>
        <p className="mt-0.5 text-[11.5px] text-ink-3">
          몇 달 단위의 흐름입니다. 이번 주의 움직임은 아래 「지금 부는 바람」에서 봅니다. 점수는 프로그램이 규칙대로 계산하며 예측이 아닙니다.
        </p>
      </div>
      {commentary}
      {frame && <div className="mb-4">{frame}</div>}
      <div className={`grid gap-3 md:grid-cols-2 ${bubble ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
        <ScoreCard
          reading={empty("global_liquidity")}
          guide={TIDE_GUIDES.global_liquidity!}
          parts={LIQUIDITY_PARTS.map((p) => ({ label: p.label, reading: empty(p.key) }))}
          href="/macro/liquidity"
          extra={
            liquidity ? (
              <div className="mt-3 border-t border-border/60 pt-2">
                {/* ⭐ 운영자 요청: 유동성 카드 하단 한 줄 요약 — 프로그램이 저장된 구성으로 쓴다(LLM 없음) */}
                <p className="text-[12px] leading-relaxed text-ink">{liquidity.oneLine}</p>
                <LiquidityDialog view={liquidity} analysis={analysis} />
              </div>
            ) : undefined
          }
        />
        {/* ⭐ 원칙 ⑥ — 대표 지표(금리인상 확률)를 앞줄로. 자리는 홈 섹션 계획표 §2-1 */}
        <RateCard rates={rates} />
        {bubble && <BubbleCard score={bubble} />}
        <ScoreCard reading={empty("engine_heat")} guide={TIDE_GUIDES.engine_heat!} href="/macro/inflation" />
      </div>
    </section>
  );
}
