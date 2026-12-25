/**
 * `MacroPoint`에서 「계열마다 최근 N점」·「계열마다 마지막 날짜·수집 시각」을 **표를 훑지 않고** 꺼내는 SQL.
 *
 * ## 왜 (2026-12-25)
 * 예전 모양(`ROW_NUMBER() OVER (PARTITION BY …)`)은 30만 행 표를 통째로 번호 매겨 한 번에 **120만 행**을 읽었다
 * (약 0.7초). 화면 몇 개가 동시에 열리면 D1이 「overloaded」로 거부해 공개 화면이 500을 냈다.
 * 기본키 (seriesKey, date)를 타고 계열 이름만 건너뛰며 찾고, 계열마다 N번째 최근 날짜부터만 읽는다 —
 * 같은 결과에 약 6천 행 · 11ms(운영 자료로 대조).
 *
 * ⚠ SQLite는 `OFFSET`에 바깥 칸을 쓸 수 없다. 그래서 필요량이 다른 묶음을 `UNION ALL`로 나눈다.
 */
import { BASE_POINTS } from "./window";

/** 계열 이름 목록 — 색인에서 「다음으로 큰 이름」만 되풀이해 찾는다(DISTINCT는 표 전체를 훑는다). */
const SERIES_CTE = `WITH RECURSIVE k(s) AS (
  SELECT MIN(seriesKey) FROM MacroPoint
  UNION ALL
  SELECT (SELECT MIN(seriesKey) FROM MacroPoint WHERE seriesKey > k.s) FROM k WHERE k.s IS NOT NULL
)`;

export const MAX_DATES_SQL = `${SERIES_CTE}
SELECT k.s AS seriesKey, (SELECT MAX(date) FROM MacroPoint q WHERE q.seriesKey = k.s) AS maxDate
  FROM k WHERE k.s IS NOT NULL`;

/**
 * 계열마다 마지막 관측일과 마지막 수집 시각.
 * ⚠ 색인 (seriesKey, updatedAt)을 탄다 — 없애면 결과는 같지만 다시 30만 행을 읽는다.
 */
export const SERIES_META_SQL = `${SERIES_CTE}
SELECT k.s AS seriesKey,
       (SELECT MAX(date) FROM MacroPoint q WHERE q.seriesKey = k.s) AS asOf,
       (SELECT MAX(updatedAt) FROM MacroPoint q WHERE q.seriesKey = k.s) AS fetchedAt
  FROM k WHERE k.s IS NOT NULL`;

export function recentPointsSql(needBySeries: ReadonlyMap<string, number>): {
  sql: string;
  params: (string | number)[];
} {
  // 기본보다 더 필요한 계열만 묶는다(대부분은 기본으로 충분하다).
  const tiers = new Map<number, string[]>();
  for (const [key, n] of needBySeries) {
    if (n <= BASE_POINTS) continue;
    tiers.set(n, [...(tiers.get(n) ?? []), key]);
  }

  const params: (string | number)[] = [];
  // N번째로 최근인 날짜. 점이 N개보다 적으면 처음부터 전부('').
  const from = (n: number, where: string, keys: string[]) => {
    params.push(n - 1, ...keys);
    return `SELECT k.s, COALESCE((SELECT q.date FROM MacroPoint q WHERE q.seriesKey = k.s
      ORDER BY q.date DESC LIMIT 1 OFFSET ?), '') FROM k WHERE k.s IS NOT NULL${where}`;
  };
  const marks = (keys: string[]) => keys.map(() => "?").join(", ");

  const parts = [...tiers.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([n, keys]) => from(n, ` AND k.s IN (${marks(keys)})`, keys));
  const special = [...tiers.values()].flat();
  parts.push(from(BASE_POINTS, special.length ? ` AND k.s NOT IN (${marks(special)})` : "", special));

  return {
    sql: `${SERIES_CTE}, w(s, d) AS MATERIALIZED (
  ${parts.join("\n  UNION ALL ")}
)
SELECT p.seriesKey, p.date, p.value FROM w CROSS JOIN MacroPoint p
 WHERE p.seriesKey = w.s AND p.date >= w.d
 ORDER BY p.seriesKey ASC, p.date ASC`,
    params,
  };
}
