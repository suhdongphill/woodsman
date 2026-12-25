import Link from "next/link";
import { asOfStamp } from "@/lib/format";
import { chipStatusLabel } from "@/lib/macro/signal";
import type { RegimeFrame } from "@/lib/scores/regime-summary";
import type { IndicatorView } from "@/features/macro/service";

/**
 * 배당주 인컴 설계 머리 — 조류·바람(S6 · 2026-12-25 · 설계서 §4-1 ①). **참고 표시만** 한다.
 *
 * ⚠ 새 숫자를 만들지 않는다. 홈과 같은 로더(`gcrmHomeSnapshots` · `loadMacroOverview().headlines`)의 결과를 받아 그린다.
 * ⚠ 점수·순위를 움직이지 않는다. 「금리가 이러니 금융지주를 늘려라」 같은 섹터 기울기는 1차 출처 근거를 찾은 뒤(S8).
 * ⚠ null = 읽지 못함. 「지표 없음」과 섞지 않는다.
 */
export function MacroBackdrop({ frame, winds }: { frame: RegimeFrame | null; winds: IndicatorView[] | null }) {
  return (
    <section aria-label="조류와 바람" className="mb-4 rounded-xl border border-border bg-card p-4 text-[12px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[13px] font-medium text-ink">지금의 조류와 바람</h2>
        <span className="text-[11px] text-muted">참고 표시입니다. 아래 점수와 순위에는 들어가지 않습니다.</span>
      </div>

      <div className="mt-2 leading-relaxed">
        <span className="mr-2 font-medium text-gray-300">조류</span>
        {frame ? (
          <>
            {frame.regimeLabel && <span className="mr-2 rounded bg-ink/10 px-1.5 py-0.5 text-[11px]">{frame.regimeLabel}</span>}
            <span className="text-gray-300">{frame.summary}</span>
            <span className="ml-2 text-[11px] text-muted">
              {frame.asOf ? asOfStamp(frame.asOf, frame.computedAt) : ""} · {frame.modelLabel}
            </span>
          </>
        ) : (
          <span className="text-yellow-400">읽지 못했습니다. 서버 로그를 확인하세요.</span>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1.5">
        <span className="-mr-3 font-medium text-gray-300">바람</span>
        {winds === null && <span className="text-yellow-400">읽지 못했습니다. 서버 로그를 확인하세요.</span>}
        {winds?.length === 0 && <span className="text-muted">아직 수집한 지표가 없습니다.</span>}
        {winds?.map((w) => {
          const status = chipStatusLabel(w.indicator.signal, w.status);
          return (
            <span key={w.indicator.key}>
              <span className="text-muted">{w.indicator.name}</span>{" "}
              <span className="font-medium tabular-nums text-ink">{w.display}</span>
              {w.changeDisplay && <span className="tabular-nums text-gray-400"> ({w.changeDisplay})</span>}
              {status && <span className="text-gray-400"> · {status}</span>}
              <span className="text-[11px] text-muted"> · {w.asOf ? `${w.asOf} 기준` : "수집 전"}</span>
              {w.stripDelay && <span className="text-amber-300"> ▲ {w.stripDelay}</span>}
            </span>
          );
        })}
        <Link href="/macro" className="text-sky-400 hover:underline">
          지표 전체 보기
        </Link>
      </div>
    </section>
  );
}
