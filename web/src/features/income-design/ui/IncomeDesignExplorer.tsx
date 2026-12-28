"use client";

/**
 * 배당주 인컴 설계 — 후보 탐색(2번 조각 · 2026-12-24 · 관리자 전용).
 *
 * ⚠ 데이터는 D1(볼트 배치가 싣는 IncomeRun·IncomeCandidate)에서 서버가 읽어 넘긴다(2026-12-24 A2).
 *   전에는 운영자가 model.json을 골라 브라우저에서 읽었다 — 운영자 「자동으로 분석해서 화면에 보여주는 것」으로 바꿨다.
 * ⚠ 점수가 두 벌이다(S3 · 2026-12-25): **자동 점수**(auto-score.ts · 후보군 안 상대 위치)와 **조언자(muse) 엑셀 손점수**.
 *   판정(핵심 후보·통과…)은 손점수에만 있다 — 경계값이 손점수용이라 자동 점수에 붙이지 않는다.
 *   자동 수집 값(배당 최근 결산·PBR·시총·EPS 성장·수급)은 칸 머리에 「자동」을 단다.
 * ⚠ 계산은 전부 `lib/income-design`이 한다. 이 파일은 보여 주기만 한다.
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import { Card, EmptyState } from "@/components/ui/Card";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { cx } from "@/lib/format";
import type {
  Company,
  IncomeModel,
  Reliability,
  Sector,
  Verdict,
} from "@/lib/income-design/types";
import { SCORE_KEYS, SCORE_LABELS, SECTORS } from "@/lib/income-design/types";
import {
  scoreAll,
  flowVerdict,
  type ScoredCompany,
} from "@/lib/income-design/score";
import {
  DEFAULT_FILTER,
  SORT_LABELS,
  explore,
  verdictCounts,
  type ExploreFilter,
  type SortKey,
} from "@/lib/income-design/explore";
import {
  AUTO_SCORE_VERSION,
  autoScoreAll,
  type AutoScore,
} from "@/lib/income-design/auto-score";
import { GAP_LABELS, mainReasons, scoreGaps, type ScoreGap } from "@/lib/income-design/score-gap";
import { orphanPicks, type IncomePick } from "@/lib/income-design/picks";
import {
  lowItems,
  uncheckedConditions,
  weaknesses,
} from "@/lib/income-design/weakness";
import { capitalLines, capitalShortfall } from "@/lib/income-design/bank-capital";
import { PickStar } from "./PickStar";
import { PortfolioPicker } from "./PortfolioPicker";

const VERDICTS: Verdict[] = ["핵심 후보", "통과", "주의", "제외"];
const RELIABILITIES: Reliability[] = ["높음", "보통", "낮음"];
const VERDICT_TONE: Record<Verdict, BadgeTone> = {
  "핵심 후보": "gold",
  통과: "emerald",
  주의: "warn",
  제외: "danger",
};
const RELIABILITY_TONE: Record<Reliability, BadgeTone> = {
  높음: "emerald",
  보통: "neutral",
  낮음: "warn",
};

/** 소수 → %. 미확인은 「—」(0%로 보이지 않게). */
function pct(v: number | null, digits = 1) {
  return v === null ? "—" : `${(v * 100).toFixed(digits)}%`;
}
function num(v: number | null, digits = 2) {
  return v === null ? "—" : v.toFixed(digits);
}

/** 억원 → 「50.9조」 · 「3,483억」 */
function eokText(v: number | null) {
  if (v === null) return "—";
  return v >= 10000
    ? `${(v / 10000).toFixed(1)}조`
    : `${Math.round(v).toLocaleString()}억`;
}

/** ISO 시각 → 「12/24 23:20」(KST로 읽는다 — 볼트 시각은 KST, D1 시각은 UTC Z) */
function stamp(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** 칸 머리 표시: 자동 수집(a) · 조언자 엑셀(x) */
function Src({ k }: { k: "a" | "x" }) {
  return k === "a" ? (
    <span
      className="ml-1 rounded bg-sky-500/15 px-1 text-[9px] text-sky-300"
      title="시스템이 매일 자동으로 모은 값"
    >
      자동
    </span>
  ) : (
    <span
      className="ml-1 rounded bg-ink/10 px-1 text-[9px] text-gray-400"
      title="조언자(muse) 엑셀 값 — 사람이 매긴 값"
    >
      엑셀
    </span>
  );
}

/** 외국인+기관 20영업일 순매수(백만원 → 억원). 부호와 색을 함께(색만으로 말하지 않는다). */
function FlowCell({
  f,
}: {
  f: { foreignM: number | null; instM: number | null } | null;
}) {
  if (!f || f.foreignM === null || f.instM === null)
    return <Missing>—</Missing>;
  const v = (f.foreignM + f.instM) / 100;
  return (
    <span
      className={v >= 0 ? "text-up" : "text-down"}
      title={`외국인 ${(f.foreignM / 100).toFixed(0)}억 · 기관 ${(f.instM / 100).toFixed(0)}억`}
    >
      {v >= 0 ? "+" : "−"}
      {Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}억
    </span>
  );
}

function Missing({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-gray-600" title="미확인(빈칸) — 0이 아닙니다">
      {children}
    </span>
  );
}

function Cell({
  v,
  text,
  estimate,
}: {
  v: number | null;
  text: string;
  estimate?: boolean;
}) {
  if (v === null) return <Missing>—</Missing>;
  return (
    <span>
      {text}
      {estimate && (
        <sup className="ml-0.5 text-[9px] text-sky-400" title="추정치(E)">
          E
        </sup>
      )}
    </span>
  );
}

function ToggleChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T[];
  onChange: (v: T[]) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] text-muted w-14 shrink-0">{label}</span>
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(on ? value.filter((x) => x !== o) : [...value, o])
            }
            className={cx(
              "px-2 py-0.5 rounded-md border text-[11px] leading-5",
              on
                ? "bg-gold-500/15 text-gold-400 border-gold-500/40"
                : "text-gray-400 border-border hover:border-gold-600/40",
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

/** 자동 점수의 근거 — 항목마다 원자료 값과 점수. 결측은 「—」(분모에서 뺐다). */
function AutoBreakdown({ a }: { a: AutoScore }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="mb-1.5 text-muted">
        자동 점수 근거 <Src k="a" /> · 후보군 안 상대 위치(0~100) · 반영률{" "}
        {pct(a.coverage, 0)}
        {a.unranked && (
          <span className="text-yellow-400"> · 순위 밖: {a.unranked}</span>
        )}
      </p>
      <ul className="grid gap-x-6 gap-y-0.5 md:grid-cols-2">
        {SCORE_KEYS.map((k) => (
          <li key={k} className="flex justify-between gap-3">
            <span className="text-gray-400">
              {SCORE_LABELS[k]}
              <span className="text-gray-500">
                {" "}
                · {a.items[k].parts
                  .map((p) => `${p.label} ${p.value ?? "—"}`)
                  .join(" · ")}
              </span>
            </span>
            <span className="tabular-nums text-gray-200">
              {num(a.items[k].score, 0)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-gray-300 tabular-nums">
        {num(a.weighted, 1)} − 감점 {a.penalty.toFixed(1)} = {num(a.final, 1)}
        {a.flags.length > 0 && (
          <span className="text-red-300">
            {" "}
            · {a.flags.map((f) => `${f.label} −${f.points}`).join(" · ")}
          </span>
        )}
      </p>
    </div>
  );
}

/** 순위 차 — 화살표와 말을 함께(색만으로 말하지 않는다). */
function gapRankText(rank: number) {
  if (rank === 0) return "순위 같음";
  return rank > 0 ? `▲ 자동이 ${rank}계단 높음` : `▼ 자동이 ${-rank}계단 낮음`;
}
const signed1 = (v: number) => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(1)}`;

/** 표의 비고 — 순위 차와 같은 쪽으로 가장 크게 민 까닭 둘. 숫자 전체는 펼친 줄에 있다. */
function GapNote({ g }: { g: ScoreGap }) {
  const why = mainReasons(g);
  return (
    <>
      <span className="whitespace-nowrap text-gray-200">{gapRankText(g.rank)}</span>
      {why.map((r) => (
        <span key={r.key} className="block text-[11px] leading-snug text-gray-400">
          {GAP_LABELS[r.key]}: {r.text}
        </span>
      ))}
    </>
  );
}

function GapBreakdown({ g }: { g: ScoreGap }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="mb-1.5 text-muted">
        자동과 엑셀이 다른 까닭 · {gapRankText(g.rank)} · 후보군 평균 차를 빼면 자동이 {signed1(g.total)}점
      </p>
      <ul className="space-y-0.5">
        {g.reasons.map((r) => (
          <li key={r.key} className="flex gap-3">
            <span className="w-10 shrink-0 text-right tabular-nums text-gray-200">{signed1(r.points)}</span>
            <span className="text-gray-400">
              {GAP_LABELS[r.key]} <span className="text-gray-500">· {r.text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-gray-500">
        +는 자동이, −는 엑셀이 더 후하게 본 몫입니다. 모두 더하면 위의 점수가 됩니다. 어느 쪽이 맞는지는 말하지 않습니다.
      </p>
    </div>
  );
}

/** 금융지주 건전성 — 자본비율은 요구 수준과 함께(점수가 아니라 조건). 은행과 비은행은 자가 달라 이름을 다르게 적는다. */
function BankLines({ c }: { c: Company }) {
  const lines = capitalLines(c);
  const short = capitalShortfall(c);
  const cap = c.bankCapital;
  const b = c.dart?.bank;
  const note = "text-gray-500";
  return (
    <>
      {lines.length > 0 ? (
        <p className={short ? "text-red-300" : "text-gray-300"}>
          {lines.map((l) => `${l.label} ${pct(l.value, 2)}(요구 ${pct(l.required, 1)})`).join(" · ")} →{" "}
          {short ? "요구 수준에 못 미침 · 배당이 제한될 수 있음" : "요구 수준을 지킴"}
          <span className={note}>
            {" "}
            {cap ? (
              <>
                (<a href={cap.url} target="_blank" rel="noopener noreferrer" className="underline">{cap.src}</a> · {cap.asOf} 기준
                {cap.provisional ? " · 잠정치" : ""})
              </>
            ) : (
              `(${b?.reportPeriod} 보고서 · 은행지주의 자본비율과 다른 지표)`
            )}
          </span>
        </p>
      ) : (
        <p className="text-yellow-400">자본비율이 요구 수준을 지키는지 확인하지 못했습니다.</p>
      )}
      {b?.kind === "bank" && (
        <p className="text-gray-300">
          부실채권 비율 {pct(b.npl, 2)}
          {b.npl !== null && b.nplPrev !== null ? `(직전 연말 ${pct(b.nplPrev, 2)})` : ""}
          <span className={note}> ({b.reportPeriod} 보고서 · 그룹 기준)</span>
        </p>
      )}
    </>
  );
}

function Detail({ s }: { s: ScoredCompany }) {
  const c = s.company;
  const r = c.risk;
  const wk = weaknesses(c);
  const low = s.auto ? lowItems(s.auto) : [];
  const unchecked = uncheckedConditions(c);
  const d = c.dart;
  return (
    <div className="space-y-4 text-[12px] leading-relaxed">
      {/* 사면 안 되는 이유를 먼저 — 설계서 §4-1 ② */}
      <div
        className={cx(
          "rounded-xl border p-3",
          wk.length ? "border-red-500/30 bg-red-500/5" : "border-border",
        )}
      >
        <p
          className={cx(
            "mb-1 font-medium",
            wk.length ? "text-red-300" : "text-gray-400",
          )}
        >
          약점{" "}
          {wk.length
            ? `${wk.length}건`
            : c.dart || c.auto
              ? "— 자동 조건에 걸린 것 없음"
              : "— 자료 수집 전(모름)"}{" "}
          <Src k="a" />
        </p>
        {wk.length > 0 && (
          <ul className="space-y-0.5">
            {wk.map((w) => (
              <li key={w.key}>
                <span className="text-gray-200">{w.label}</span>{" "}
                <span className="text-gray-400">· {w.detail}</span>{" "}
                <span className="text-[11px] text-gray-500">({w.source})</span>
              </li>
            ))}
          </ul>
        )}
        {low.length > 0 && (
          <p className="mt-1.5 text-gray-400">
            자동 점수가 낮은 항목(50 미만):{" "}
            {low
              .map((x) => `${SCORE_LABELS[x.key]} ${num(x.score, 0)}`)
              .join(" · ")}
          </p>
        )}
        {unchecked.length > 0 && (
          <p className="mt-1.5 text-yellow-400/90">
            확인하지 못한 조건: {unchecked.join(" · ")}
          </p>
        )}
      </div>
      {d && (
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <p className="text-muted mb-1">배당 이력(DART · 보통주 DPS)</p>
            <p className="text-gray-200 tabular-nums">
              {d.dividend
                ? Object.entries(d.dividend.dps)
                    .map(([y, v]) => `${y.slice(2)}년 ${v.toLocaleString()}`)
                    .join(" · ")
                : "—"}
            </p>
            {d.dividend?.faceAdjustedYears && (
              <p className="text-gray-500">
                액면 변경 맞춤: {d.dividend.faceAdjustedYears.join(", ")}년
              </p>
            )}
            <p className="text-gray-400">
              배당성향 {pct(d.dividend?.payoutRatio ?? null, 0)} · 결산 수익률{" "}
              {pct(d.dividend?.yieldDart ?? null)} · 배당 결정 공시(12개월){" "}
              {d.disclosures
                ? `${d.disclosures.dividendDecision.length}회`
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-muted mb-1">
              재무(DART {d.finance?.fy ?? ""} · {d.finance?.basis ?? ""})
            </p>
            <p className="text-gray-300">
              부채비율{" "}
              {c.sector === "금융지주"
                ? "— (금융지주는 은행 부채 구조라 비교하지 않는다)"
                : pct(d.finance?.debtRatio ?? null, 0)}{" "}
              · ROE {pct(d.finance?.roe ?? null)}
            </p>
            {c.sector === "금융지주" && <BankLines c={c} />}
            <p className="text-gray-400">
              직전 분기 순이익{" "}
              {d.lastQuarter
                ? `${d.lastQuarter.fy}Q${d.lastQuarter.q} ${Math.round(d.lastQuarter.netIncome / 1e8).toLocaleString()}억`
                : "—"}{" "}
              · 최대주주{" "}
              {d.majorHolder?.pct != null ? pct(d.majorHolder.pct) : "—"}
              {d.majorHolder?.topName ? `(${d.majorHolder.topName})` : ""}
            </p>
          </div>
          <div>
            <p className="text-muted mb-1">주주환원 공시(12개월)</p>
            <p className="text-gray-300">
              자기주식 취득 결정{" "}
              {d.buyback
                ? `${d.buyback.count}건${d.buyback.amountEok ? ` · ${Math.round(d.buyback.amountEok).toLocaleString()}억` : ""}`
                : "—"}
            </p>
            <p className="text-gray-400">
              소각 결정 {d.disclosures?.cancel.length ?? "—"}건 ·
              기업가치제고계획 {d.disclosures?.valueUp.length ?? "—"}건
              {d.insider90d
                ? ` · 내부자(90일) ${d.insider90d.netShares >= 0 ? "+" : "−"}${Math.abs(d.insider90d.netShares).toLocaleString()}주`
                : ""}
            </p>
          </div>
        </div>
      )}
      {s.gap && <GapBreakdown g={s.gap} />}
      {s.auto && <AutoBreakdown a={s.auto} />}
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <p className="text-muted mb-1.5">항목 점수(0~100 입력값 · 엑셀)</p>
          <ul className="space-y-0.5">
            {SCORE_KEYS.map((k) => (
              <li key={k} className="flex justify-between gap-3">
                <span className="text-gray-400">{SCORE_LABELS[k]}</span>
                <span className="tabular-nums text-gray-200">
                  {s.scores[k]}
                  {k === "flow" && s.flowScoreImputed && (
                    <span
                      className="ml-1 text-yellow-400"
                      title="미확인 → 중립 60"
                    >
                      중립
                    </span>
                  )}
                </span>
              </li>
            ))}
            <li className="flex justify-between gap-3 border-t border-border pt-1 mt-1">
              <span className="text-gray-400">가중점수 − 감점</span>
              <span className="tabular-nums text-gray-200">
                {s.weighted.toFixed(2)} − {s.penalty.toFixed(1)} ={" "}
                {s.final.toFixed(2)}
              </span>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-muted mb-1.5">
            레드플래그 {s.flags.length ? `${s.flags.length}건` : "없음"}
          </p>
          {s.flags.length > 0 && (
            <ul className="space-y-0.5">
              {s.flags.map((f) => (
                <li key={f.key} className="flex justify-between gap-3">
                  <span className="text-gray-300">{f.label}</span>
                  <span className="tabular-nums text-red-300">−{f.points}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-muted mt-3 mb-1">수급(20일)</p>
          <p className="text-gray-300">
            {flowVerdict(r.foreign20d, r.inst20d)}
          </p>
          <p className="text-muted mt-3 mb-1">자사주</p>
          <p className="text-gray-300">
            {r.buybackType ?? "미확인"}
            {r.buybackType === "보유 자사주 소각" && (
              <span className="text-yellow-400"> · 새 매수 수요 아님</span>
            )}
            {r.newBuybackEok !== null &&
              ` · 신규 ${r.newBuybackEok.toLocaleString()}억`}
            {r.cancelStatus && ` · 소각 ${r.cancelStatus}`}
          </p>
        </div>
        <div>
          <p className="text-muted mb-1.5">
            자동 수집 <Src k="a" />{" "}
            {c.auto?.priceAsOf ? `· 시세 기준 ${c.auto.priceAsOf}` : ""}
          </p>
          {c.auto ? (
            <p className="text-gray-300 mb-3">
              가격 {c.auto.price?.toLocaleString() ?? "—"}원 · DPS{" "}
              {c.auto.dpsTrailing?.toLocaleString() ?? "—"}원 · PER{" "}
              {num(c.auto.per)} · 추정PER {num(c.auto.fper)} · 거래대금{" "}
              {c.auto.tradingValue20
                ? `${eokText(c.auto.tradingValue20.avgEok)}(20일 평균)`
                : `${eokText(c.auto.tradingValueEok)}(하루치)`}
              {c.auto.errors.length > 0 && (
                <span className="block text-yellow-400/90">
                  못 받은 것: {c.auto.errors.join(" · ")}
                </span>
              )}
            </p>
          ) : (
            <p className="text-yellow-400/90 mb-3">아직 자동 수집 전입니다.</p>
          )}
          {c.stabilityNote && (
            <p>
              <span className="text-muted">안정성 </span>
              <span className="text-gray-300">{c.stabilityNote}</span>
            </p>
          )}
          {c.valueUpNote && (
            <p>
              <span className="text-muted">밸류업 </span>
              <span className="text-gray-300">{c.valueUpNote}</span>
            </p>
          )}
          {c.riskNote && (
            <p>
              <span className="text-muted">위험 </span>
              <span className="text-gray-300">{c.riskNote}</span>
            </p>
          )}
          {r.earningsNote && (
            <p>
              <span className="text-muted">실적·이벤트 </span>
              <span className="text-gray-300">{r.earningsNote}</span>
            </p>
          )}
          <p className="mt-2 text-muted">
            기준 {c.asOfNote ?? "미확인"} · 위험 기준일 {r.riskAsOf ?? "미확인"}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-3">
            {c.sourceUrl ? (
              <a
                className="text-sky-400 hover:underline"
                href={c.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                출처
              </a>
            ) : (
              <Missing>출처 없음</Missing>
            )}
            {r.riskSourceUrl && (
              <a
                className="text-sky-400 hover:underline"
                href={r.riskSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                위험 출처
              </a>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

function scoreModel(model: IncomeModel, picks: IncomePick[] | null) {
  const opt = { weights: model.weights, params: model.params };
  const auto = autoScoreAll(model.companies, opt);
  const codes = new Set(picks?.map((p) => p.stockCode));
  const both: ScoredCompany[] = scoreAll(model.companies, opt).map((s) => ({
    ...s,
    auto: auto.get(s.company.name),
    picked: s.company.stockCode !== null && codes.has(s.company.stockCode),
  }));
  const { gaps, meanGap } = scoreGaps(both, model.weights);
  return { scored: both.map((s) => ({ ...s, gap: gaps.get(s.company.name) })), meanGap };
}

const TABS = [
  { key: "table", label: "후보 살펴보기" },
  { key: "pick", label: "포트폴리오 고르기" },
] as const;

function Explorer({
  model,
  picks,
  scored,
  meanGap,
}: {
  model: IncomeModel;
  scored: ScoredCompany[];
  /** 자동 − 엑셀 최종점수의 후보군 평균 */
  meanGap: number | null;
  picks: IncomePick[] | null;
}) {
  const pickedRows = scored.filter((s) => s.picked);
  const orphans = picks ? orphanPicks(picks, model.companies) : [];
  const [pickError, setPickError] = useState<string | null>(null);
  const counts = useMemo(() => verdictCounts(scored), [scored]);
  const relCounts = useMemo(() => {
    const o: Record<Reliability, number> = { 높음: 0, 보통: 0, 낮음: 0 };
    for (const s of scored) o[s.reliability]++;
    return o;
  }, [scored]);

  const [filter, setFilter] = useState<ExploreFilter>(DEFAULT_FILTER);
  const [sort, setSort] = useState<SortKey>("final");
  const [desc, setDesc] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const result = useMemo(
    () => explore(scored, filter, sort, desc),
    [scored, filter, sort, desc],
  );
  const set = (p: Partial<ExploreFilter>) => setFilter((f) => ({ ...f, ...p }));
  const lowShare = relCounts["낮음"] / scored.length;

  return (
    <div className="space-y-5">
      {/* 앞줄: 기준일 · 판정 분포 · 신뢰도 — 표를 읽기 전에 「이 숫자를 얼마나 믿을지」를 먼저 본다 */}
      <Card padding="p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
          <span className="text-gray-300">
            기준일 <strong className="text-ink">{model.meta.modelAsOf}</strong>{" "}
            · {scored.length}개
          </span>
          <span className="flex flex-wrap gap-1.5">
            {VERDICTS.map((v) => (
              <Badge key={v} tone={VERDICT_TONE[v]}>
                {v} {counts[v]}
              </Badge>
            ))}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {RELIABILITIES.map((r) => (
              <Badge key={r} tone={RELIABILITY_TONE[r]}>
                신뢰도 {r} {relCounts[r]}
              </Badge>
            ))}
          </span>
          <span className="ml-auto text-[11px] text-muted">
            배치 적재 {stamp(model.meta.collectedAt)} · 시세 수집{" "}
            {stamp(model.meta.autoFetchedAt)} · DART{" "}
            {stamp(model.meta.dartFetchedAt)}
          </span>
        </div>
        <p className="mt-3 text-[12px] text-sky-300/90">
          점수가 두 벌입니다. 「자동」({AUTO_SCORE_VERSION})은 시스템이 모은 값으로
          후보군 안의 상대 위치를 매긴 것이고, 「엑셀」은 조언자(muse)의
          손점수입니다. 판정은 손점수에만 있습니다. 자동 점수가 높다고 싸거나
          안전하다는 뜻은 아닙니다 — 반영률과 약점을 함께 보세요.
        </p>
        {meanGap !== null && (
          <p className="mt-2 text-[12px] text-gray-400">
            자동 점수는 후보 전체로 봐도 엑셀보다 평균 {Math.abs(meanGap).toFixed(1)}점{" "}
            {meanGap < 0 ? "낮습니다" : "높습니다"}. 점수를 매기는 자가 다르기 때문이니 점수보다 <strong className="text-gray-300">순위</strong>를
            견주세요. 「비고」가 종목마다 다른 까닭을 적습니다. 두 순위가 비슷하다는 것은 평가가 일치한다는 뜻일 뿐, 안전하거나
            성장한다는 검증은 아직 없습니다.
          </p>
        )}
        {lowShare >= 0.5 && (
          <p className="mt-3 text-[12px] text-yellow-300/90">
            ⚠ 신뢰도 「낮음」이 {relCounts["낮음"]}개(
            {Math.round(lowShare * 100)}%)입니다. 점수는 공개 지표와 정성 판단을
            합친 입력값이고, 빈칸(—)은 0이 아니라 미확인입니다.
          </p>
        )}
      </Card>

      <Card padding="p-4">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={filter.query}
              onChange={(e) => set({ query: e.target.value })}
              placeholder="기업명·핵심사업"
              aria-label="기업명·핵심사업 검색"
              className="w-48 rounded-lg border border-border bg-transparent px-2.5 py-1 text-[13px] text-gray-200"
            />
            <label className="flex items-center gap-1.5 text-[12px] text-gray-400">
              현금배당 ≥
              <select
                value={filter.minYield ?? ""}
                onChange={(e) =>
                  set({
                    minYield:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                className="rounded-md border border-border bg-card px-1.5 py-0.5 text-gray-200"
              >
                <option value="">제한 없음</option>
                {[0.03, 0.04, 0.05, 0.06].map((v) => (
                  <option key={v} value={v}>
                    {v * 100}%
                    {v === model.params.cashYieldHurdle ? " (허들)" : ""}
                  </option>
                ))}
              </select>
            </label>
            {filter.minYield !== null && (
              <label className="flex items-center gap-1.5 text-[12px] text-gray-400">
                <input
                  type="checkbox"
                  checked={filter.includeUnknownYield}
                  onChange={(e) =>
                    set({ includeUnknownYield: e.target.checked })
                  }
                />
                수익률 미확인도 보기
              </label>
            )}
            <label className="flex items-center gap-1.5 text-[12px] text-gray-400">
              최종점수 ≥
              <select
                value={filter.minFinal ?? ""}
                onChange={(e) =>
                  set({
                    minFinal:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                className="rounded-md border border-border bg-card px-1.5 py-0.5 text-gray-200"
              >
                <option value="">제한 없음</option>
                <option value={model.params.cautionMin}>
                  {model.params.cautionMin} (주의 이상)
                </option>
                <option value={model.params.passMin}>
                  {model.params.passMin} (통과 이상)
                </option>
                <option value={model.params.coreMin}>
                  {model.params.coreMin} (핵심 후보)
                </option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-[12px] text-gray-400">
              <input
                type="checkbox"
                checked={filter.noFlags}
                onChange={(e) => set({ noFlags: e.target.checked })}
              />
              레드플래그 없는 것만
            </label>
            <label className="flex items-center gap-1.5 text-[12px] text-gray-400">
              <input
                type="checkbox"
                checked={!!filter.noWeakness}
                onChange={(e) => set({ noWeakness: e.target.checked })}
              />
              약점 없는 것만
            </label>
            <label className="flex items-center gap-1.5 text-[12px] text-gray-400">
              <input
                type="checkbox"
                checked={!!filter.onlyPicked}
                disabled={picks === null}
                onChange={(e) => set({ onlyPicked: e.target.checked })}
              />
              ★ 관심만 {picks === null ? "—" : pickedRows.length}
            </label>
          </div>
          <ToggleChips<Sector>
            label="섹터"
            options={SECTORS}
            value={filter.sectors}
            onChange={(v) => set({ sectors: v })}
          />
          <ToggleChips<Verdict>
            label="판정"
            options={VERDICTS}
            value={filter.verdicts}
            onChange={(v) => set({ verdicts: v })}
          />
          <ToggleChips<Reliability>
            label="신뢰도"
            options={RELIABILITIES}
            value={filter.reliabilities}
            onChange={(v) => set({ reliabilities: v })}
          />
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-gray-400">
            <label className="flex items-center gap-1.5">
              정렬
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="rounded-md border border-border bg-card px-1.5 py-0.5 text-gray-200"
              >
                {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                  <option key={k} value={k}>
                    {SORT_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setDesc((d) => !d)}
              className="rounded-md border border-border px-2 py-0.5 text-gray-300"
            >
              {desc ? "높은 순 ↓" : "낮은 순 ↑"}
            </button>
            <span className="text-muted">미확인(—)은 어느 순서든 맨 뒤</span>
            <button
              type="button"
              onClick={() => setFilter(DEFAULT_FILTER)}
              className="ml-auto text-sky-400 hover:underline"
            >
              필터 초기화
            </button>
          </div>
        </div>
      </Card>

      <p className="text-[12px] text-muted">
        ★ 관심은 혼자 보는 표시입니다. 공개되지 않습니다. 공개는{" "}
        <Link
          href="/admin/model-portfolio"
          className="text-sky-400 hover:underline"
        >
          대표 포트폴리오 관리
        </Link>
        의 「공개 종목 고르기」에서 합니다(ISA에 담긴 후보군만 /income에 나옵니다).
      </p>
      {picks === null && (
        <p role="alert" className="text-[12px] text-red-300">
          관심 목록을 읽지 못했습니다(D1 오류) — 「관심 없음」이 아닙니다. 별표를
          바꿀 수 없습니다.
        </p>
      )}
      {pickError && (
        <p role="alert" className="text-[12px] text-red-300">
          {pickError}
        </p>
      )}
      {orphans.length > 0 && (
        <p className="text-[12px] text-yellow-300/90">
          지금 후보군에 없는 관심 {orphans.length}개:{" "}
          {orphans.map((p) => (
            <span key={p.stockCode} className="mr-2 inline-flex items-center">
              {p.name}
              <PickStar
                code={p.stockCode}
                name={p.name}
                picked
                onError={setPickError}
              />
            </span>
          ))}
        </p>
      )}

      <p className="text-[12px] text-muted">
        {result.rows.length}개 / {result.total}개
        {filter.minYield !== null && result.unknownYield > 0 && (
          <>
            {" "}
            · 수익률 미확인 {result.unknownYield}개{" "}
            {result.hiddenUnknownYield > 0 ? (
              <span className="text-yellow-400">숨김</span>
            ) : (
              "포함(판단 불가)"
            )}
          </>
        )}
      </p>

      {result.rows.length === 0 ? (
        <EmptyState
          title="조건에 맞는 후보가 없습니다"
          description="필터를 풀어 보세요."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[1590px] text-[12px]">
            <thead className="bg-ink/5 text-muted">
              <tr className="text-left">
                <th className="pl-3 py-2 font-medium">관심</th>
                <th className="px-3 py-2 font-medium">순위</th>
                <th className="px-3 py-2 font-medium">기업</th>
                <th className="px-3 py-2 font-medium text-right">
                  자동 점수
                  <Src k="a" />
                </th>
                <th className="px-3 py-2 font-medium text-right">
                  점수
                  <Src k="x" />
                </th>
                <th className="px-3 py-2 font-medium">
                  판정
                  <Src k="x" />
                </th>
                <th className="px-3 py-2 font-medium">비고 · 두 점수가 다른 까닭</th>
                <th className="px-3 py-2 font-medium text-right">
                  배당 최근 결산
                  <Src k="a" />
                </th>
                <th className="px-3 py-2 font-medium text-right">
                  배당 E<Src k="x" />
                </th>
                <th className="px-3 py-2 font-medium text-right">
                  PBR
                  <Src k="a" />
                </th>
                <th className="px-3 py-2 font-medium text-right">
                  EPS 성장
                  <Src k="a" />
                </th>
                <th className="px-3 py-2 font-medium text-right">
                  시총
                  <Src k="a" />
                </th>
                <th className="px-3 py-2 font-medium text-right">
                  외+기 20일
                  <Src k="a" />
                </th>
                <th className="px-3 py-2 font-medium text-right">
                  무감액
                  <Src k="a" />
                </th>
                <th className="px-3 py-2 font-medium text-right">
                  ROE
                  <Src k="a" />
                </th>
                <th className="px-3 py-2 font-medium text-right">
                  약점
                  <Src k="a" />
                </th>
                <th className="px-3 py-2 font-medium text-right">감점</th>
                <th className="px-3 py-2 font-medium">신뢰도</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((s) => {
                const c = s.company;
                const a = c.auto ?? null;
                const dv = c.dart?.dividend ?? null;
                const wk = weaknesses(c);
                const isOpen = open === c.name;
                return [
                  <tr
                    key={c.name}
                    onClick={() => setOpen(isOpen ? null : c.name)}
                    className={cx(
                      "border-t border-border cursor-pointer hover:bg-cardHover",
                      isOpen && "bg-cardHover",
                    )}
                  >
                    <td className="pl-3 py-2">
                      <PickStar
                        code={c.stockCode}
                        name={c.name}
                        picked={picks === null ? null : !!s.picked}
                        onError={setPickError}
                      />
                    </td>
                    <td className="px-3 py-2 tabular-nums text-gray-400">
                      {s.rank}
                      <span className="text-[10px] text-gray-600">
                        {" "}
                        · 섹터 {s.sectorRank}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        className="text-left"
                      >
                        <span className="text-ink font-medium">
                          {c.name}
                        </span>
                        <span className="block text-[10px] text-muted">
                          {c.sector}
                        </span>
                      </button>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {s.auto?.rank != null ? (
                        <>
                          <span className="text-ink font-semibold">
                            {num(s.auto.final, 1)}
                          </span>
                          <span className="block text-[10px] text-muted">
                            {s.auto.rank}위 · 반영 {pct(s.auto.coverage, 0)}
                          </span>
                          {c.sector === "금융지주" && s.auto.items.stability.score === null && (
                            <span className="block text-[10px] text-muted">재무안정성 빼고 채점</span>
                          )}
                        </>
                      ) : (
                        <span
                          className="text-[10px] text-yellow-400"
                          title={s.auto?.unranked ?? "자료 없음"}
                        >
                          순위 밖
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-ink font-semibold">
                      {s.final.toFixed(2)}
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={VERDICT_TONE[s.verdict]}>{s.verdict}</Badge>
                    </td>
                    <td className="min-w-[280px] max-w-[320px] px-3 py-2">
                      {s.gap ? (
                        <GapNote g={s.gap} />
                      ) : (
                        <span className="text-[11px] text-gray-500">
                          견줄 수 없음: {s.auto?.unranked ?? "자동 자료 없음"}
                        </span>
                      )}
                    </td>
                    <td
                      className={cx(
                        "px-3 py-2 text-right tabular-nums",
                        (a?.dividendYieldTrailing ?? 0) >=
                          model.params.cashYieldHurdle && "text-gold-400",
                      )}
                    >
                      <Cell
                        v={a?.dividendYieldTrailing ?? null}
                        text={pct(a?.dividendYieldTrailing ?? null)}
                      />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-gray-400">
                      <Cell
                        v={c.dividendYield}
                        text={pct(c.dividendYield)}
                        estimate
                      />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      <Cell v={a?.pbr ?? null} text={num(a?.pbr ?? null)} />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      <Cell
                        v={a?.epsGrowthNext ?? null}
                        text={pct(a?.epsGrowthNext ?? null)}
                        estimate
                      />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      <Cell
                        v={a?.marketCapEok ?? null}
                        text={eokText(a?.marketCapEok ?? null)}
                      />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      <FlowCell f={a?.flow20 ?? null} />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {dv ? (
                        <span
                          className={
                            dv.cutYears.length ? "text-yellow-300" : ""
                          }
                          title={`DPS ${Object.entries(dv.dps)
                            .map(([y, v]) => `${y}:${v.toLocaleString()}`)
                            .join(" · ")}`}
                        >
                          {dv.noCutStreak}년
                        </span>
                      ) : (
                        <Missing>—</Missing>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      <Cell
                        v={c.dart?.finance?.roe ?? null}
                        text={pct(c.dart?.finance?.roe ?? null)}
                      />
                    </td>
                    <td
                      className={cx(
                        "px-3 py-2 text-right tabular-nums",
                        wk.length ? "text-red-300" : "text-gray-600",
                      )}
                    >
                      {c.dart || a ? wk.length : <Missing>—</Missing>}
                    </td>
                    <td
                      className={cx(
                        "px-3 py-2 text-right tabular-nums",
                        s.penalty > 0 ? "text-red-300" : "text-gray-600",
                      )}
                    >
                      {s.penalty > 0 ? `−${s.penalty.toFixed(1)}` : "0"}
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={RELIABILITY_TONE[s.reliability]}>
                        {s.reliability}
                      </Badge>
                    </td>
                  </tr>,
                  isOpen && (
                    <tr key={`${c.name}-detail`} className="bg-cardHover/60">
                      <td colSpan={18} className="px-4 py-4">
                        <Detail s={s} />
                      </td>
                    </tr>
                  ),
                ];
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] text-muted leading-relaxed">
        E = 추정치. 현금배당 금색 = 허들 {pct(model.params.cashYieldHurdle, 0)}{" "}
        이상. 점수는 엑셀 「모델_가중치」와 같은 식으로 다시 계산한 값이다(대조:
        scripts/income-design/verify.ts). 관리자 검토용 — 공개 여부와 표현은
        따로 정한다.
      </p>
    </div>
  );
}

export function IncomeDesignExplorer({
  model,
  picks,
}: {
  model: IncomeModel;
  /** null = 읽지 못함(빈 배열 = 관심 없음) */
  picks: IncomePick[] | null;
}) {
  const { scored, meanGap } = useMemo(() => scoreModel(model, picks), [model, picks]);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("table");
  return (
    <div className="space-y-5">
      <div className="flex gap-2" role="group" aria-label="화면 고르기">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cx(
              "rounded-lg border px-3 py-1.5 text-[13px]",
              tab === t.key
                ? "border-gold/60 text-gold"
                : "border-border text-gray-400 hover:text-gray-200",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* 숨기기만 한다 — 오갈 때 거르기·고친 비중이 지워지지 않게 */}
      <div hidden={tab !== "table"}>
        <Explorer model={model} picks={picks} scored={scored} meanGap={meanGap} />
      </div>
      <div hidden={tab !== "pick"}>
        <PortfolioPicker scored={scored} params={model.params} />
      </div>
    </div>
  );
}
