/**
 * 「실제 누름」 판정 — 순수 모듈(2026-12-26).
 *
 * ## 왜 누름을 세나
 * 전에는 `/go/…` 주소를 **열기만 해도** 한 번으로 셌다. 일반 브라우저인 척하는 자동 방문을 UA로는 못 거른다.
 * 12/26 12:52에 글 14개와 대표 글이 7초 안에 모두 찍혔고, 12/12~25에 홈에서 나간 클릭 203회 · 홈 조회 23회였다.
 * 그래서 브라우저에서 사람이 링크를 누른 순간만 센다(`PressBeacon` → `/api/click`).
 *
 * ⚠ 완벽하지 않다. 브라우저를 진짜처럼 조종하는 프로그램은 여기도 통과한다.
 * ⚠ RSS 리더에서 누른 것은 우리 화면이 아니라서 세지 못한다.
 */

/** 누름 집계가 온전히 찬 첫날(KST). 이 날보다 앞선 기간과는 비교하지 않는다. */
export const PRESS_SINCE = "2026-12-27";

/** 같은 링크를 이 시간 안에 다시 누르면 한 번으로 본다(두 번 누르기 습관). */
export const PRESS_REPEAT_MS = 2_000;

const TARGET = /^\/go\/([A-Za-z0-9][A-Za-z0-9._-]{0,150})\/?$/;

/** 링크 주소 → 대상 키. 우리 사이트의 `/go/…`가 아니면 null. */
export function pressTargetFromHref(href: string, origin: string): string | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null; // 주소가 아닌 값(`javascript:` 조각 등) — 셀 대상이 아니다
  }
  if (url.origin !== origin) return null;
  return TARGET.exec(url.pathname)?.[1] ?? null;
}

/** 서버가 받은 대상 키의 모양 확인. 실제로 있는 대상인지는 목적지를 찾아 확인한다. */
export function isPressTarget(value: unknown): value is string {
  return typeof value === "string" && TARGET.test(`/go/${value}`);
}

/**
 * 사람이 누른 것인가.
 * - `isTrusted`가 거짓이면 스크립트가 만든 이벤트다.
 * - 왼쪽(0)·가운데(1) 단추만 이동을 일으킨다. 키보드 Enter도 브라우저가 0번 클릭으로 알린다.
 */
export function isHumanPress(event: { isTrusted: boolean; button: number }, webdriver: boolean): boolean {
  return event.isTrusted && !webdriver && (event.button === 0 || event.button === 1);
}

/**
 * 대시보드 카드의 합계. `PRESS_SINCE`부터만 센다.
 * ⚠ 아무도 누르지 않은 날은 DB에 행이 없을 수 있다. 빠뜨리지 않고 0으로 적는다 — 그날은 **센 날**이다.
 */
export function summarizePresses(daily: { date: string; press: number }[], today: string) {
  const by = new Map(daily.map((d) => [d.date, d.press]));
  const recent: { date: string; press: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const date = new Date(Date.parse(`${today}T00:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10);
    if (date < PRESS_SINCE) break;
    recent.push({ date, press: by.get(date) ?? 0 });
  }
  return {
    today: recent[0]?.press ?? 0,
    week: recent.reduce((s, d) => s + d.press, 0),
    total: daily.reduce((s, d) => (d.date >= PRESS_SINCE ? s + d.press : s), 0),
    recent,
  };
}
