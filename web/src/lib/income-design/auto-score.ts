/**
 * 배당주 인컴 모델 — 자동 채점 v3(S3 · 2026-12-25 · v2·v3 2026-12-26). 원자료(auto·dart) → 항목 점수 0~100 → 가중점수 − 감점.
 *
 * ⚠ 구간 값을 지어내지 않는다(설계서 §4). 그래서 두 가지 변환만 쓴다:
 *   ① 백분위 — 같은 실행의 후보군 안에서 몇 번째인가(0 = 가장 불리 · 100 = 가장 유리 · 동점은 가운데 순위).
 *   ② 사실 비율 — 「볼 수 있는 해 중 감액 없이 이어진 해」·「세 가지 환원 공시 중 확인된 것」.
 *   → 점수는 **후보군 안의 상대 위치**다. 절대적으로 싸다·안전하다는 뜻이 아니고, 후보군이 바뀌면 점수도 바뀐다.
 *   → 그래서 엑셀의 판정 경계(75/65/50)를 이 점수에 쓰지 않는다(손점수용 경계다). v1은 순위만 낸다.
 * ⚠ 결측은 분모에서 뺀다. 0점도 중립 60도 아니다. 몇 %를 보고 낸 점수인지 `coverage`로 함께 낸다.
 * ⚠ 최근 현금배당이 확인되지 않은 종목은 **순위를 매기지 않는다**(설계서 §2 공통 거름 「최근 사업연도 현금배당 있음」).
 *   결측 규칙만 두면 배당 없는 종목이 배당 항목을 건너뛰고 인컴 1위가 된다(2026-12-25 대조에서 실제로 나왔다).
 * ⚠ 일부러 뺀 것:
 *   - 금융지주 부채비율(은행 부채 구조) → 재무안정성은 결측으로 둔다.
 *     v2: 자본비율은 점수가 아니라 **조건**이다. 요구 수준에 못 미치면 순위를 매기지 않는다(`bank-capital.ts` 머리에 근거).
 *   - 최대주주 지분율(높은 것이 좋은지 나쁜지 근거가 없다) → 유동성만 본다.
 *   - 「보유분 소각 중심」·「전망 하향」·「일회성 이익」·자회사 의존도 감점(자료나 임계 근거가 없다).
 * v3: 유동성은 거래대금 **20일 평균**이다. 하루치는 평균의 0.26~7.6배로 흔들렸다(12/24 · 58종목).
 *   ⚠ 20일 평균이 하나라도 있는 실행에서는 하루치를 섞지 않는다(없는 종목은 결측). 옛 실행만 하루치로 읽는다.
 * 감점 폭·상한·가중치는 조언자(muse) 채택값(params·weights)을 그대로 쓴다.
 */
import { capitalShortfall } from "./bank-capital";
import { flowVerdict, redFlagPenalty, type RedFlag } from "./score";
import { SCORE_KEYS, type Company, type ModelParams, type ScoreKey, type Weights } from "./types";

export const AUTO_SCORE_VERSION = "auto-v3";

export interface AutoPart {
  label: string;
  /** 사람이 읽는 원자료 값. 결측이면 null */
  value: string | null;
  /** 0~100. 결측이면 null */
  score: number | null;
}

export interface AutoItem {
  /** 확인된 부분 점수의 평균. 전부 결측이면 null */
  score: number | null;
  parts: AutoPart[];
}

export interface AutoScore {
  items: Record<ScoreKey, AutoItem>;
  /** 결측을 뺀 가중평균. 볼 수 있는 항목이 하나도 없으면 null */
  weighted: number | null;
  flags: RedFlag[];
  penalty: number;
  final: number | null;
  /** 0~1 — 가중치 중 실제 자료로 채운 몫 */
  coverage: number;
  /** 순위를 매기지 않은 까닭. 매겼으면 null */
  unranked: string | null;
  rank: number | null;
}

/** 후보군 안 백분위(0~100 · 클수록 큰 값). 비교할 다른 값이 없으면 null. */
export function percentile(v: number, all: number[]): number | null {
  if (all.length < 2) return null;
  const less = all.filter((x) => x < v).length;
  const equal = all.filter((x) => x === v).length;
  return ((less + (equal - 1) / 2) / (all.length - 1)) * 100;
}

/** 배당수익률: Naver 최근 값. 비어 있으면 DART 최근 사업연도 DPS ÷ 현재가. */
export function trailingYield(c: Company): number | null {
  const y = c.auto?.dividendYieldTrailing ?? null;
  if (y !== null) return y;
  const d = c.dart?.dividend;
  const dps = d?.dps[String(d.fy)];
  const price = c.auto?.price ?? null;
  return dps === undefined || !price ? null : dps / price;
}

type Raw = (c: Company) => number | null;
const flowNetEok: Raw = (c) => {
  const f = c.auto?.flow20;
  return !f || f.foreignM === null || f.instM === null ? null : (f.foreignM + f.instM) / 100;
};
const flowToCap: Raw = (c) => {
  const n = flowNetEok(c);
  const m = c.auto?.marketCapEok;
  return n === null || !m ? null : n / m;
};
const debtRatio: Raw = (c) => (c.sector === "금융지주" ? null : (c.dart?.finance?.debtRatio ?? null));
// PER이 아니라 이익수익률(1/PER)로 줄 세운다 — 적자(음수 PER)가 「가장 싸다」로 읽히지 않는다.
const earningsYield: Raw = (c) => (c.auto?.fper ? 1 / c.auto.fper : null);

const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;

export function autoScoreAll(companies: Company[], opt: { weights: Weights; params: ModelParams }): Map<string, AutoScore> {
  const { weights, params } = opt;
  /** 백분위 부분 점수. low = 낮을수록 유리 */
  const ranked = (label: string, raw: Raw, text: (v: number) => string, low = false) => {
    const all = companies.map(raw).filter((v): v is number => v !== null);
    return (c: Company): AutoPart => {
      const v = raw(c);
      const p = v === null ? null : percentile(v, all);
      return { label, value: v === null ? null : text(v), score: p === null ? null : low ? 100 - p : p };
    };
  };

  const eok = (v: number) => `${v.toLocaleString()}억`;
  const turnover = companies.some((c) => c.auto?.tradingValue20)
    ? ranked("거래대금(20일 평균)", (c) => c.auto?.tradingValue20?.avgEok ?? null, eok)
    : ranked("거래대금(하루치)", (c) => c.auto?.tradingValueEok ?? null, eok);

  const rules: Record<ScoreKey, ((c: Company) => AutoPart)[]> = {
    dividend: [ranked("배당수익률", trailingYield, (v) => pct(v)), noCutPart],
    stability: [ranked("부채비율(낮을수록)", debtRatio, (v) => pct(v, 0), true)],
    growth: [ranked("차년 EPS 성장(E)", (c) => c.auto?.epsGrowthNext ?? null, (v) => pct(v))],
    valuation: [
      ranked("PBR(낮을수록)", (c) => c.auto?.pbr ?? null, (v) => v.toFixed(2), true),
      ranked("추정 이익수익률(E)", earningsYield, (v) => pct(v)),
    ],
    valueUp: [valueUpPart],
    liquidityGovernance: [turnover],
    flow: [ranked("외국인+기관 20일 ÷ 시총", flowToCap, (v) => pct(v, 2))],
  };

  const out = new Map<string, AutoScore>();
  for (const c of companies) {
    const items = {} as Record<ScoreKey, AutoItem>;
    let num = 0;
    let den = 0;
    let covered = 0;
    let total = 0;
    for (const k of SCORE_KEYS) {
      const parts = rules[k].map((f) => f(c));
      const seen = parts.flatMap((p) => (p.score === null ? [] : [p.score]));
      const score = seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length : null;
      items[k] = { score, parts };
      total += weights[k];
      covered += (weights[k] * seen.length) / parts.length;
      if (score !== null) {
        num += score * weights[k];
        den += weights[k];
      }
    }
    const weighted = den > 0 ? num / den : null;
    const flags = autoFlags(c, params);
    const penalty = redFlagPenalty(flags, params.penaltyCap);
    out.set(c.name, {
      items,
      weighted,
      flags,
      penalty,
      final: weighted === null ? null : weighted - penalty,
      coverage: total > 0 ? covered / total : 0,
      unranked: (trailingYield(c) ?? 0) > 0 ? capitalShortfall(c) : "최근 현금배당이 확인되지 않음",
      rank: null,
    });
  }
  const finals = [...out.values()].flatMap((s) => (s.final === null || s.unranked ? [] : [s.final]));
  for (const s of out.values()) {
    const f = s.final;
    if (f !== null && !s.unranked) s.rank = 1 + finals.filter((x) => x > f + 1e-9).length;
  }
  return out;
}

function noCutPart(c: Company): AutoPart {
  const label = "감액 없이 이어진 해";
  const d = c.dart?.dividend;
  const span = d ? Object.keys(d.dps).length - 1 : 0;
  if (!d || span < 1) return { label, value: null, score: null };
  return { label, value: `${d.noCutStreak}/${span}년`, score: (d.noCutStreak / span) * 100 };
}

function valueUpPart(c: Company): AutoPart {
  const label = "12개월 환원 공시(계획·취득·소각)";
  const d = c.dart;
  if (!d?.disclosures || !d.buyback) return { label, value: null, score: null };
  const done = [
    d.disclosures.valueUp.length ? "계획" : "",
    d.buyback.count ? "취득" : "",
    d.disclosures.cancel.length ? "소각" : "",
  ].filter(Boolean);
  return { label, value: done.length ? done.join("·") : "없음", score: (done.length / 3) * 100 };
}

/** 자료로 확인되는 감점만. 자료가 없으면 감점하지 않는다(모름). */
export function autoFlags(c: Company, p: ModelParams): RedFlag[] {
  const out: RedFlag[] = [];
  const f = c.auto?.flow20;
  const fv = flowVerdict(f?.foreignM ?? null, f?.instM ?? null);
  if (fv === "동반 순매도") out.push({ key: "jointSelling", label: "외국인·기관 동반 순매도", points: p.pJointSelling });
  else if (fv === "외국인 매도·기관 흡수" || fv === "외국인 매도·기관 일부 흡수")
    out.push({ key: "foreignSell", label: "외국인 순매도(기관 흡수)", points: p.pForeignSellInstAbsorb });
  if (c.dart?.insider90d && c.dart.insider90d.netShares < 0)
    out.push({ key: "insiderSale", label: "내부자 순매도(90일)", points: p.pInsiderSale });
  if (c.dart?.lastQuarter?.loss) out.push({ key: "quarterLoss", label: "직전 분기 순손실", points: p.pNextQuarterLoss });
  // 최근 사업연도에 줄인 것만. 그 전의 감액은 「감액 없이 이어진 해」가 이미 반영한다.
  const d = c.dart?.dividend;
  if (d && d.cutYears.includes(d.fy)) out.push({ key: "dividendCut", label: "최근 사업연도 배당 축소", points: p.pDividendCut });
  return out;
}
