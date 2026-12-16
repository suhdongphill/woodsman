/**
 * 자료 가져오기 — 외부에서 받아 D1에 **누적**한다.
 *
 * ## 왜 서버가 직접 가져오나
 * 지금까지는 윈도우 PC의 작업 스케줄러가 주 1회 돌면서 옵시디언 볼트의 HTML을 고쳤다.
 * PC가 꺼져 있으면 멈추고, 사이트는 그 사실을 알 수 없다. 사이트가 스스로 받아 오면
 * **어디서든 버튼 하나로** 갱신되고, 실패도 사이트가 기록한다.
 *
 * FRED CSV와 Yahoo 차트 API는 **키가 필요 없다.** 그래서 시크릿 없이 동작한다.
 *
 * ## 규칙
 * - ⚠ 지표 하나가 실패해도 나머지는 계속 간다. 다만 **반드시 기록**한다
 *   (`MacroIngest.detail`). 조용히 옛 값을 보여주는 것이 이 프로젝트에서 가장 크게 데인 사고다.
 * - ⚠ 받은 값은 **원값 그대로** 넣는다. YoY 같은 변환은 읽을 때 한다.
 * - 처음 받을 때는 오래된 것까지, 이미 쌓여 있으면 최근 구간만 받는다(왕복을 줄인다).
 */
import { resolveApiEnv } from "@/features/ai/credentials";
import { autoIndicators, findIndicator, type MacroIndicator } from "@/lib/macro/catalog";
import { cmeContractSymbol, contractMonthsToFetch, labelMatchesMonth, pointsForContract } from "@/lib/macro/fedfutures";
import { dropFuturePoints } from "@/lib/macro/observed";
import { computeAndSaveScores, type ScoreComputeSummary } from "@/features/scores/compute";
import { collectPublicNews, type NewsCollectSummary } from "@/features/news/collect";
import { fetchTreasury } from "@/lib/macro/treasury-fetch";
import { fetchImf } from "@/lib/macro/imf";
import { fetchDefiLlama } from "@/lib/macro/defillama";
import {
  dedupeByDate,
  parseEcosJson,
  parseFredCsv,
  parseNaverTotalInfo,
  parseYahooChart,
  parseYahooShortName,
} from "@/lib/macro/parse";
import type { SeriesPoint } from "@/lib/macro/series";
import {
  finishIngest,
  loadMaxDates,
  recordObservations,
  startIngest,
  upsertPoints,
  type IngestDetail,
} from "./repository";

/** 처음 받을 때 어디까지 거슬러 올라갈지. 사이클을 보려면 최소 두 번의 침체가 필요하다. */
const HISTORY_START = "1990-01-01";
/** 이미 쌓여 있을 때 받는 구간(일). 통계 수정본까지 다시 받으려면 넉넉해야 한다. */
const REFRESH_DAYS = 500;
/**
 * ⚠ 월·분기 계열은 **3년 + 여유**를 받는다(2026-11-25). 되감아 쓰는 창(`rewriteBackDays`)보다 짧게 받으면
 *   되감기를 늘려도 쓸 값이 없다.
 */
const REFRESH_DAYS_SLOW = 1200;

/** 이 빈도의 계열을 다시 받을 때 몇 일 전부터 받나. */
function refreshDays(freq: MacroIndicator["freq"]): number {
  return freq === "m" || freq === "q" ? REFRESH_DAYS_SLOW : REFRESH_DAYS;
}

const FETCH_TIMEOUT_MS = 20_000;

/** ECOS 한 번 요청으로 받는 최대 행 수. 월간 계열 30년치가 360행이라 넉넉하다. */
const ECOS_MAX_ROWS = 1_000;

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

/** 응답이 안 오면 영원히 매달리지 않는다 — 한 지표가 전체 수집을 잡아먹는다. */
async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        // Yahoo는 브라우저 UA가 아니면 막는 경우가 있다.
        "User-Agent": "Mozilla/5.0 (compatible; WoodsmanMacroBot/1.0)",
        Accept: "text/csv,application/json,*/*",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFred(seriesId: string, from: string): Promise<SeriesPoint[]> {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}&cosd=${from}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`FRED ${seriesId} 응답 ${res.status}`);

  const points = parseFredCsv(await res.text());
  if (points.length === 0) throw new Error(`FRED ${seriesId} 응답에 값이 없습니다`);
  return points;
}

/**
 * Yahoo 시세.
 *
 * 기본은 **월봉**이다 — 거시 비교에 일봉은 필요 없고 점 수가 40배 늘어난다.
 * ⚠ 다만 **발표 주기가 일간(`freq: "d"`)인 지표는 일봉으로 받는다**(2026-08-22).
 *   달러인덱스·금·주가지수를 월봉으로 받으면 `asOf`가 늘 월초로 찍혀서,
 *   신선도 판정이 **매일 "기한초과"라고 거짓말을 한다.** 판정을 붙였으면 입력도 맞춰야 한다.
 *   일봉은 `max`가 너무 크므로 최초 수집도 10년으로 자른다.
 */
async function fetchYahooJson(symbol: string, full: boolean, daily: boolean): Promise<unknown> {
  const interval = daily ? "1d" : "1mo";
  const range = full ? (daily ? "10y" : "max") : daily ? "1y" : "2y";
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Yahoo ${symbol} 응답 ${res.status}`);
  return res.json();
}

async function fetchYahoo(symbol: string, full: boolean, daily: boolean): Promise<SeriesPoint[]> {
  const points = parseYahooChart(await fetchYahooJson(symbol, full, daily));
  if (points.length === 0) throw new Error(`Yahoo ${symbol} 응답에 값이 없습니다`);
  return points;
}

/**
 * 근월물 선물 — ⚠ **값보다 먼저 「어느 달 계약인가」를 확인한다.**
 *
 * 선물의 근월물은 달이 바뀌면 다른 계약이다. 어느 달인지 모르는 가격은 어느 회의의 기대인지도
 * 모르는 값이고, 그런 값으로 확률을 내면 **그럴듯하게 틀린다**(`^MOVE`가 실은 TIPS 지수였던
 * 2026-09-07과 같은 종류다).
 *
 * ⭐ **2026-09-27부터 별칭(`ZQ=F`)이 아니라 계약월을 박은 심볼(`ZQV26.CBT`)로 받는다.**
 *   `ZQ=F`는 Yahoo가 여러 계약을 이어 붙인 계열이었고, 이름표(「…,Oc」)와 가격(9월물)이 서로 다른 계약이었다
 *   (`lib/macro/fedfutures.ts` `cmeContractSymbol` 머리말). 이름표만 믿고 세운 9/13의 불변식이 실제로는 지켜지지 않았다.
 *
 * ⚠ 불변식은 그대로다 — **저장된 점의 계약월 = 시세일의 다음 달.** 다음 달 계약을 받아 그 불변식에 맞는 날(이번 달 날짜)만 남긴다.
 * ⚠ 심볼의 달과 이름표가 어긋나면 **저장하지 않는다** — Yahoo가 심볼 규칙을 바꾼 것이다(멈추는 편이 틀린 값보다 낫다).
 * ⚠ 만기가 지난 계약은 Yahoo에 없다 — 그래서 `full`(처음 받기)이어도 과거 전체를 다시 만들 수는 없다. 받을 수 있는 달만 받는다.
 */
async function fetchFrontContract(symbol: string, full: boolean, offset = 1): Promise<SeriesPoint[]> {
  const root = symbol.replace(/=F$/, "");
  const today = new Date().toISOString().slice(0, 10);
  const out: SeriesPoint[] = [];

  for (const month of contractMonthsToFetch(today, offset)) {
    const contractSymbol = cmeContractSymbol(root, month);
    const json = await fetchYahooJson(contractSymbol, full, true);
    const shortName = parseYahooShortName(json);
    if (!labelMatchesMonth(shortName, month)) {
      throw new Error(
        `${contractSymbol}의 이름표 "${shortName}"가 ${month} 계약을 말하지 않습니다 — 심볼 규칙이 바뀐 듯하니 값을 저장하지 않았습니다.`,
      );
    }
    out.push(...pointsForContract(parseYahooChart(json), month, offset));
  }

  if (out.length === 0) {
    throw new Error(`${root} 근월물 — 받은 계약(${contractMonthsToFetch(today, offset).join(", ")})에 불변식에 맞는 시세가 없습니다`);
  }
  // 두 계약에서 받으면 날짜가 겹칠 수 없다(불변식이 날짜로 계약을 가른다) — 그래도 정렬은 믿지 않고 한다.
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** ECOS 주기 코드 — 발표 주기를 한국은행의 표기로 바꾼다. */
const ECOS_CYCLE: Record<string, string> = { d: "D", m: "M", q: "Q" };

/** 주기별 기간 표기. `M`이면 `202601`, `D`면 `20260105`. */
function ecosPeriod(day: string, cycle: string): string {
  const digits = day.replace(/-/g, "");
  if (cycle === "D") return digits;
  if (cycle === "Q" || cycle === "M") return digits.slice(0, 6);
  return digits.slice(0, 4);
}

/**
 * 한국은행 ECOS.
 *
 * ⚠ **인증키가 필요하다**(`ECOS_API_KEY`). 없으면 이 지표만 실패로 남긴다 —
 *    키가 없는 것과 한국은행이 값을 안 준 것이 같아 보이면 안 된다.
 * ⚠ 오류도 **HTTP 200**으로 오기 때문에 판정은 `parseEcosJson`이 한다.
 * `sourceId`는 `통계표/항목` 꼴이다(예: `722Y001/0101000` = 한국은행 기준금리).
 */
async function fetchEcos(
  sourceId: string,
  freq: string,
  apiKey: string,
  from: string,
): Promise<SeriesPoint[]> {
  if (!apiKey) {
    throw new Error("ECOS_API_KEY가 없습니다 — 한국은행 오픈API 키를 등록하세요");
  }

  const [stat, item] = sourceId.split("/");
  if (!stat || !item) throw new Error(`ECOS 소스 ID 형식이 틀렸습니다: ${sourceId}`);

  const cycle = ECOS_CYCLE[freq];
  if (!cycle) throw new Error(`ECOS가 지원하지 않는 주기입니다: ${freq}`);

  const start = ecosPeriod(from, cycle);
  const end = ecosPeriod(new Date().toISOString().slice(0, 10), cycle);
  const url = `https://ecos.bok.or.kr/api/StatisticSearch/${encodeURIComponent(apiKey)}/json/kr/1/${ECOS_MAX_ROWS}/${stat}/${cycle}/${start}/${end}/${item}`;

  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`ECOS ${stat} 응답 ${res.status}`);

  const points = parseEcosJson(await res.json());
  if (points.length === 0) throw new Error(`ECOS ${stat} 응답에 값이 없습니다`);
  return points;
}

/**
 * 인증키를 읽는다 — **관리자 화면 보관함(암호화 DB) 우선, 없으면 시크릿·`.env`.**
 * ⚠ 판단을 여기서 다시 구현하지 않는다. AI 키와 **같은 보관함·같은 순서**를 쓴다
 *    (`features/ai/credentials.ts`) — 순서가 갈리면 "등록했는데 안 먹네"가 생긴다.
 */
async function readEcosKey(): Promise<string> {
  const env = await resolveApiEnv();
  return (env.ECOS_API_KEY ?? "").trim();
}

/**
 * 네이버 금융 — 컨센서스 기반 「추정PER」처럼 **공표 시계열이 없는 값**을 오늘 시점으로 잰다.
 *
 * ⚠ 발표 계열이 아니라 **매일 다시 재는 관측**이다. 그래서 기준일이 관측일(KST)이고,
 *    과거를 소급해 받을 수 없다 — 오늘부터 하루씩 쌓인다.
 * ⚠ 공개 웹 화면이 쓰는 것과 같은 응답이다. 키가 필요 없다.
 * `sourceId`는 `종목코드/항목이름` 꼴이다(예: `000660/추정PER`).
 */
async function fetchNaver(sourceId: string): Promise<SeriesPoint[]> {
  const [code, key] = sourceId.split("/");
  if (!code || !key) throw new Error(`네이버 소스 ID 형식이 틀렸습니다: ${sourceId}`);

  const res = await fetchWithTimeout(
    `https://m.stock.naver.com/api/stock/${encodeURIComponent(code)}/integration`,
  );
  if (!res.ok) throw new Error(`네이버 ${code} 응답 ${res.status}`);

  // 관측일은 **KST 기준 오늘**이다. UTC로 찍으면 밤에 받은 값이 어제로 들어간다.
  const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  return parseNaverTotalInfo(await res.json(), key, today);
}

/** 미 재무부 Fiscal Data API. 무료·키 없음. */
async function fetchIndicator(
  indicator: MacroIndicator,
  hasHistory: boolean,
  ecosKey: string,
): Promise<SeriesPoint[]> {
  if (!indicator.sourceId) throw new Error("소스 ID가 없습니다(수동 지표)");

  if (indicator.source === "FRED") {
    return fetchFred(indicator.sourceId, hasHistory ? daysAgo(refreshDays(indicator.freq)) : HISTORY_START);
  }
  if (indicator.source === "YAHOO") {
    if (indicator.frontContract) return fetchFrontContract(indicator.sourceId, !hasHistory, indicator.contractOffset ?? 1);
    return fetchYahoo(indicator.sourceId, !hasHistory, indicator.freq === "d");
  }
  if (indicator.source === "NAVER") {
    return fetchNaver(indicator.sourceId);
  }
  if (indicator.source === "ECOS") {
    return fetchEcos(
      indicator.sourceId,
      indicator.freq,
      ecosKey,
      hasHistory ? daysAgo(refreshDays(indicator.freq)) : HISTORY_START,
    );
  }
  if (indicator.source === "TREASURY") {
    return fetchTreasury(indicator.sourceId, hasHistory ? daysAgo(REFRESH_DAYS) : HISTORY_START);
  }
  if (indicator.source === "IMF") {
    return fetchImf(indicator.sourceId, hasHistory ? daysAgo(refreshDays(indicator.freq)) : HISTORY_START);
  }
  if (indicator.source === "DEFILLAMA") {
    return fetchDefiLlama(indicator.sourceId, hasHistory ? daysAgo(REFRESH_DAYS) : HISTORY_START);
  }
  throw new Error(`알 수 없는 출처: ${indicator.source}`);
}

/** 이미 가진 마지막 기준일에서 며칠까지 되돌려 다시 쓸 것인가 — 일·주간 계열. */
const REWRITE_BACK_DAYS = 60;
/**
 * ⚠ 월·분기 계열은 **3년**(2026-11-25 사고 · 운영자 결정). 60일로는 BEA 연간 수정(매년 9월 · 몇 해를 거슬러 고친다)이
 *   영원히 안 들어왔다 — 근원 PCE 2024-09 이후 21개월이 FRED와 달라, 6개월 연율이 +2.4%(실제 +2.9%)로 나왔다.
 *   월간 계열 하나에 36점이라 매일 다시 써도 부담이 작다. 일·주간은 점이 많아 60일 그대로.
 */
const REWRITE_BACK_DAYS_SLOW = 3 * 366;

/** 빈도별 되감기 일수. */
export function rewriteBackDays(freq: MacroIndicator["freq"] | undefined): number {
  return freq === "m" || freq === "q" ? REWRITE_BACK_DAYS_SLOW : REWRITE_BACK_DAYS;
}

/**
 * 무엇을 쓸지 고른다.
 *
 * 처음이면 전부. 이미 있으면 **마지막 기준일에서 60일 전부터**만 쓴다(월·분기는 3년 — `rewriteBackDays`).
 * 60일을 되감는 이유: 고용·물가 통계는 발표 뒤 한두 번 수정된다. 새로 생긴 점만 쓰면
 * 옛 값이 영원히 틀린 채로 남는다. 반대로 전 구간을 매번 다시 쓰면 한 번 수집에 3분이
 * 넘게 걸린다(실제로 그랬다). 그 사이를 60일로 잡았다.
 */
export function pointsToWrite(
  points: SeriesPoint[],
  known: string | undefined,
  freq?: MacroIndicator["freq"],
): { toWrite: SeriesPoint[]; added: number } {
  if (!known) return { toWrite: points, added: points.length };

  const from = new Date(Date.parse(`${known}T00:00:00.000Z`) - rewriteBackDays(freq) * 86_400_000)
    .toISOString()
    .slice(0, 10);

  return {
    toWrite: points.filter((p) => p.date >= from),
    added: points.filter((p) => p.date > known).length,
  };
}

export type IngestResult = {
  runId: string;
  okCount: number;
  failCount: number;
  addedPoints: number;
  detail: IngestDetail[];
  /** 수집 뒤 점수 계산 결과. ⚠ 실패하면 `error` — 수집 결과는 그대로 유효하다 */
  scores: ScoreComputeSummary | { error: string };
  /** 파도 기사 수집 결과. ⚠ 실패해도 수집·점수 결과는 그대로 유효하다 */
  news: NewsCollectSummary | { error: string };
};

/**
 * 자동 지표를 받아 누적한다.
 *
 * `keys`를 주면 그것만(그룹 단위 재시도용), 없으면 전부.
 * 한 번에 여러 개를 병렬로 받되 동시 수를 제한한다 — 한 번에 40개를 던지면 상대가 막는다.
 */
export async function ingestMacro(
  options: { trigger?: string; keys?: string[]; concurrency?: number } = {},
): Promise<IngestResult> {
  /**
   * ⚠ 동시 요청 수. 2026-09-05에 4 → 6으로 올렸다.
   *    무료 플랜의 subrequest 한도(요청당 50)가 풀리면서 60개 지표가 한 번에 나가게 됐고,
   *    4개씩 15물결이면 한 번 수집에 30초 가까이 걸린다. 다만 **상대 서버가 기준**이라
   *    무한정 올리지 않는다 — FRED·Yahoo는 같은 IP의 폭주에 429로 답한다.
   *    DB 쓰기는 여전히 순차다(2026-08-06에 연결이 끊겼던 자리).
   */
  const { trigger = "MANUAL", concurrency = 6 } = options;

  const targets = options.keys?.length
    ? options.keys
        .map((k) => findIndicator(k))
        .filter((i): i is MacroIndicator => !!i && i.source !== "MANUAL")
    : autoIndicators();

  const runId = await startIngest(trigger);
  /** 지표별로 이미 가진 마지막 기준일. 여기부터 새로 쓴다. */
  const maxDates = await loadMaxDates();
  // 한 번만 읽는다 — 지표마다 읽으면 같은 값을 수십 번 꺼내게 된다.
  const ecosKey = targets.some((t) => t.source === "ECOS") ? await readEcosKey() : "";
  const detail: IngestDetail[] = [];
  let addedPoints = 0;
  /** KST 기준 오늘. 네이버 관측일 판단과 같은 기준이다. */
  const todayKst = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

  /**
   * ⚠ **네트워크는 병렬, DB 쓰기는 순차.**
   *    처음엔 지표 4개를 통째로 병렬 처리했더니 D1 연결이 끊겼다(`fetch failed`/ECONNRESET,
   *    2026-08-06). 시계열은 한 지표가 수천 점이라 동시에 쓰면 연결이 버티지 못한다.
   *    받아 오는 동안 기다리는 시간은 병렬로 줄이고, 쓰기는 한 번에 하나씩 한다.
   *
   * 한 번에 받는 개수를 제한하는 또 다른 이유는 메모리다 — 35개 시계열을 통째로 들고 있으면
   * Worker 메모리에 부담이 된다. 물결 단위로 받아서 쓰고 버린다.
   */
  for (let i = 0; i < targets.length; i += concurrency) {
    const wave = targets.slice(i, i + concurrency);

    const fetched = await Promise.all(
      wave.map(async (indicator) => {
        try {
          const known = maxDates.get(indicator.key);
          const raw = await fetchIndicator(indicator, !!known, ecosKey);
          /**
           * ⚠ 관측일이 미래인 점은 관측이 아니다(추계 계열 — `GDPPOT`은 2036년까지 있다).
           *   계열별 예외가 아니라 입구의 일반 규칙이다. 버린 수는 이력에 남긴다.
           */
          const { kept, dropped, firstDropped } = dropFuturePoints(dedupeByDate(raw), todayKst);
          return { indicator, points: kept, known, dropped, firstDropped };
        } catch (error) {
          // ⚠ 실패를 삼키지 않는다. 로그와 이력 양쪽에 남긴다.
          const message = error instanceof Error ? error.message : String(error);
          console.error(`[macro] ${indicator.key} 받기 실패`, error);
          detail.push({ key: indicator.key, ok: false, error: message });
          return null;
        }
      }),
    );

    for (const item of fetched) {
      if (!item) continue;
      try {
        const { toWrite, added } = pointsToWrite(item.points, item.known, item.indicator.freq);
        /**
         * ⚠ **L1 먼저, L2는 그다음.** L2(`MacroPoint`)는 덮어쓰므로, L1에 남기기 전에 덮으면 수정 전 값이 사라진다.
         *   L1 저장이 실패하면 이 지표를 실패로 기록하고 L2도 건드리지 않는다 — 이력이 조용히 뒤처지지 않게.
         */
        const revised = await recordObservations(
          item.indicator.key,
          item.indicator.source,
          toWrite,
          todayKst,
          "INGEST",
        );
        await upsertPoints(item.indicator.key, item.indicator.source, toWrite);
        addedPoints += added;
        detail.push({
          key: item.indicator.key,
          ok: true,
          added,
          total: item.points.length,
          latest: item.points[item.points.length - 1]?.date,
          ...(item.dropped > 0
            ? { droppedFuture: item.dropped, firstFutureDate: item.firstDropped }
            : {}),
          ...(revised > 0 ? { revised } : {}),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[macro] ${item.indicator.key} 저장 실패`, error);
        detail.push({ key: item.indicator.key, ok: false, error: `저장 실패: ${message}` });
      }
    }
  }

  const okCount = detail.filter((d) => d.ok).length;
  const failCount = detail.length - okCount;
  await finishIngest(runId, { okCount, failCount, addedPoints, detail });

  /**
   * ⭐ **점수는 수집 뒤에 계산한다** — 관리자 「산출」 버튼이 따로 없다(`features/scores/compute.ts`).
   * ⚠ 수집 기록을 먼저 닫는다. 점수 계산이 실패해도 받은 값은 이미 저장됐고, 그 사실이 이력에서 흐려지면 안 된다.
   * ⚠ 실패는 삼키지 않는다 — 로그와 반환값 양쪽에 남긴다.
   */
  let scores: IngestResult["scores"];
  try {
    scores = await computeAndSaveScores(todayKst);
  } catch (error) {
    console.error("[scores] 수집 뒤 점수 계산 실패", error);
    scores = { error: error instanceof Error ? error.message : String(error) };
  }

  /**
   * 파도(오늘의 기사) — 연준 RSS · BLS CPI(통합 계획 S3). ⚠ 거시 수집·점수와 따로 감싼다 — 기사 피드가 죽어도 지표는 산다.
   */
  let news: IngestResult["news"];
  try {
    news = await collectPublicNews();
  } catch (error) {
    console.error("[news] 수집 뒤 기사 받기 실패", error);
    news = { error: error instanceof Error ? error.message : String(error) };
  }

  return { runId, okCount, failCount, addedPoints, detail, scores, news };
}
