/**
 * 아웃바운드 클릭 집계의 DB 접근.
 *
 * 이 사이트의 1순위 성과 지표(티스토리로 넘어간 클릭)를 다룬다.
 * 개인 식별 정보는 저장하지 않고 (대상, 날짜, 합계)만 센다.
 */
import { execute, queryAll } from "./d1";
import { clickDateKey } from "./outbound";
import { PRESS_SINCE, summarizePresses } from "./press";

/**
 * 「실제 누름」 1건 기록(`/api/click`). 화면을 알면 화면별 합계도 같이 올린다.
 * ⚠ 표에 남은 `count`·`botCount`는 2026-12-27에 멈춘 옛 숫자다(자동 방문이 섞임). 쓰지도 읽지도 않는다.
 */
export async function recordPress(input: {
  target: string;
  date: string;
  path: string | null;
}): Promise<void> {
  const { target, date, path } = input;
  const now = new Date().toISOString();
  await execute(
    `INSERT INTO OutboundClick (id, target, date, pressCount, updatedAt) VALUES (?, ?, ?, 1, ?)
     ON CONFLICT(target, date) DO UPDATE SET pressCount = pressCount + 1, updatedAt = excluded.updatedAt`,
    [`${target}_${date}`, target, date, now],
  );
  if (!path) return;
  await execute(
    `INSERT INTO OutboundSource (id, path, target, date, pressCount, updatedAt) VALUES (?, ?, ?, ?, 1, ?)
     ON CONFLICT(path, target, date) DO UPDATE SET pressCount = pressCount + 1, updatedAt = excluded.updatedAt`,
    [`${date}_${target}_${path}`, path, target, date, now],
  );
}

export type ClickStats = ReturnType<typeof summarizePresses>;

/**
 * ⚠ `PRESS_SINCE`(누름을 온전히 세기 시작한 날)부터만 읽는다 — 운영자 결정 2026-12-27 「초기화하고 실제 카운트로」.
 */
export async function loadClickStats(now = new Date()): Promise<ClickStats> {
  const daily = await queryAll<{ date: string; press: number }>(
    `SELECT date, SUM(pressCount) AS press FROM OutboundClick WHERE date >= ? GROUP BY date`,
    [PRESS_SINCE],
  );
  return summarizePresses(daily, clickDateKey(now));
}

/**
 * 날짜별 실제 누름 — **릴리스 전후 비교용**.
 *
 * ⚠ `loadClickStats`는 최근 7일만 돌려준다. 전후 14일씩을 보려면 더 긴 창이 필요해서
 *    따로 둔다. 판정은 `lib/release-effect.ts`가 하고 여기는 값만 준다.
 */
export async function loadClickDaily(limit = 60): Promise<{ date: string; count: number }[]> {
  return queryAll<{ date: string; count: number }>(
    `SELECT date, SUM(pressCount) AS count FROM OutboundClick
      GROUP BY date ORDER BY date DESC LIMIT ?`,
    [limit],
  );
}
