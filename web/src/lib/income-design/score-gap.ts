/**
 * 배당주 인컴 모델 — 자동 점수와 엑셀 손점수가 다른 까닭(2026-12-28 · 운영자 「차이를 설명할 수 있는 비고란」).
 *
 * 두 점수는 자가 다르다. 자동은 후보군 안 백분위라 평균이 50 언저리이고, 손점수는 사람이 매겨 더 높다.
 *   그래서 점수를 그냥 빼면 거의 모든 종목이 「자동이 낮다」가 된다. 여기서는 두 단계로 본다:
 *   ① 순위 차 = 엑셀 순위 − 자동 순위(+면 자동이 더 높게 봄).
 *   ② 까닭 = 항목별 점수 차 × 가중치에서 **후보군 평균 차를 뺀 몫**. 항목과 감점의 몫을 더하면 정확히 `total`이다.
 * ⚠ 자동에서 결측인 항목은 분모에서 빠진다. 이는 그 종목의 가중점수를 그 항목 점수로 쓴 것과 같은 값이라, 몫도 그렇게 낸다.
 * ⚠ 어느 쪽이 맞다는 판정이 아니다. 차이가 작다고 안전하거나 성장한다는 뜻도 아니다(검증 전).
 */
import type { RedFlag, ScoredCompany } from "./score";
import { SCORE_KEYS, type ScoreKey, type Weights } from "./types";

export interface GapReason {
  key: ScoreKey | "penalty";
  /** 최종점수에 준 몫(점). +면 자동이 더 후하게 봤다 */
  points: number;
  /** 무엇이 달랐나 */
  text: string;
}

export interface ScoreGap {
  /** 엑셀 순위 − 자동 순위. +면 자동이 더 높게 봤다 */
  rank: number;
  /** 후보군 평균 차를 뺀 점수 차(점) */
  total: number;
  /** 몫의 크기 순 · 8개(항목 7 + 감점) */
  reasons: GapReason[];
}

/** 비고란용 짧은 이름 */
export const GAP_LABELS: Record<GapReason["key"], string> = {
  dividend: "배당",
  stability: "재무안정성",
  growth: "성장성",
  valuation: "저평가",
  valueUp: "주주환원",
  liquidityGovernance: "유동성·지배구조",
  flow: "수급",
  penalty: "감점",
};

const n0 = (v: number) => v.toFixed(0);
const pct1 = (v: number) => `${(v * 100).toFixed(1)}%`;

const penaltyText = (p: number, flags: RedFlag[]) =>
  flags.length ? `−${p.toFixed(1)}(${flags.map((f) => f.label).join(", ")})` : "없음";

function reasonText(s: ScoredCompany, k: ScoreKey): string {
  const item = s.auto!.items[k];
  const hand = s.scores[k];
  if (item.score === null) return `자동은 자료가 없어 뺌 · 엑셀 ${n0(hand)}`;
  const base = `자동 ${n0(item.score)} · 엑셀 ${n0(hand)}`;
  if (k === "flow" && s.flowScoreImputed) return `${base}(미확인이라 중립값)`;
  const recent = s.company.auto?.dividendYieldTrailing ?? null;
  const expected = s.company.dividendYield;
  if (k === "dividend" && recent !== null && expected !== null)
    return `${base} — 수익률 최근 결산 ${pct1(recent)}, 엑셀 전망 ${pct1(expected)}`;
  if (k === "valueUp") return `${base} — 12개월 공시: ${item.parts[0]?.value ?? "—"}`;
  const seen = item.parts.filter((p) => p.value !== null).map((p) => `${p.label} ${p.value}`);
  return `${base} — ${seen.join(", ")}`;
}

/** 자동 순위가 있는 종목만. `meanGap` = 자동 최종점수 − 엑셀 최종점수의 후보군 평균. */
export function scoreGaps(scored: ScoredCompany[], weights: Weights): { gaps: Map<string, ScoreGap>; meanGap: number | null } {
  const rows = scored.filter((s) => s.auto && s.auto.rank !== null && s.auto.weighted !== null);
  const gaps = new Map<string, ScoreGap>();
  if (!rows.length) return { gaps, meanGap: null };
  const wSum = SCORE_KEYS.reduce((t, k) => t + weights[k], 0);
  const raw = rows.map((s) => {
    const a = s.auto!;
    return {
      ...Object.fromEntries(
        SCORE_KEYS.map((k) => [k, (weights[k] * ((a.items[k].score ?? a.weighted!) - s.scores[k])) / wSum]),
      ),
      penalty: s.penalty - a.penalty,
    } as Record<GapReason["key"], number>;
  });
  const keys: GapReason["key"][] = [...SCORE_KEYS, "penalty"];
  const mean = Object.fromEntries(
    keys.map((k) => [k, raw.reduce((t, r) => t + r[k], 0) / raw.length]),
  ) as Record<GapReason["key"], number>;

  rows.forEach((s, i) => {
    const reasons = keys
      .map((key) => ({
        key,
        points: raw[i][key] - mean[key],
        text:
          key === "penalty"
            ? `자동 ${penaltyText(s.auto!.penalty, s.auto!.flags)} · 엑셀 ${penaltyText(s.penalty, s.flags)}`
            : reasonText(s, key),
      }))
      .sort((x, y) => Math.abs(y.points) - Math.abs(x.points));
    gaps.set(s.company.name, {
      rank: s.rank - s.auto!.rank!,
      total: reasons.reduce((t, r) => t + r.points, 0),
      reasons,
    });
  });
  return { gaps, meanGap: keys.reduce((t, k) => t + mean[k], 0) };
}

/**
 * 비고란에 적을 까닭 — 순위 차와 **같은 쪽으로** 가장 크게 민 것 `limit`개.
 * 순위가 같거나 점수 차의 방향이 순위와 다르면(둘이 거의 같다) 빈 배열.
 */
export function mainReasons(g: ScoreGap, limit = 2): GapReason[] {
  if (g.rank === 0 || Math.sign(g.rank) !== Math.sign(g.total)) return [];
  return g.reasons.filter((r) => Math.sign(r.points) === Math.sign(g.rank)).slice(0, limit);
}
