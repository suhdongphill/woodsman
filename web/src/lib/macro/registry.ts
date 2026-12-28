/**
 * 섹터 레지스트리 — 섹터 파일을 모아 검증하고, 화면이 쓰는 목록으로 편다.
 *
 * ## 볼트 인수인계 사양서에서 가져온 것
 * `05_Methodology/섹터 분석 파이프라인 — 인수인계 사양서.md`의 설계 원칙을 따른다.
 * - **1-1 섹터는 데이터다** — 섹터 하나 = 파일 하나(`sectors/<key>.ts`). 여기엔 등록만 한다.
 * - **1-2 이중축 금지** — 정의가 깨졌으면 조용히 넘어가지 않고 `validateSectors()`가 잡는다.
 *   (이 사이트는 지표 하나에 차트 하나라 축이 섞일 자리가 없다. 대신 같은 성격의 검증을
 *   키 중복·소스 누락에 건다.)
 * - **1-3 값을 지어내지 않는다** — 카탈로그에 값이 없다. 값은 DB에만 있다.
 *
 * ## 볼트와 일부러 다르게 한 것
 * 볼트 수집기는 `tf` 변환을 **수집 시점에** 적용해 저장한다(사양서 3-2). 여기서는
 * **원값을 저장하고 읽을 때 변환**한다. 발표 기관이 과거 값을 수정하면 원값이 있어야
 * 다시 계산할 수 있고, 변환 규칙을 고칠 때 데이터를 다시 받지 않아도 되기 때문이다.
 * 대신 사양서가 경고한 **이중 적용**을 막으려고 변환은 `lib/macro/series.ts` 한 곳에서만 한다.
 */
import { isMacroLayer } from "./layers";
import type { MacroGroup, MacroGroupKey, MacroIndicator, MacroSector } from "./types";

import { sector as rates } from "./sectors/rates";
import { sector as liquidity } from "./sectors/liquidity";
import { sector as credit } from "./sectors/credit";
import { sector as fiscal } from "./sectors/fiscal";
import { sector as inflation } from "./sectors/inflation";
import { sector as jobs } from "./sectors/jobs";
import { sector as fx } from "./sectors/fx";
import { sector as commodity } from "./sectors/commodity";
import { sector as consumer } from "./sectors/consumer";
import { sector as production } from "./sectors/production";
import { sector as supply } from "./sectors/supply";
import { sector as capex } from "./sectors/capex";
import { sector as housing } from "./sectors/housing";
import { sector as semi } from "./sectors/semi";
import { sector as leaders } from "./sectors/leaders";

/** ⚠ 새 섹터는 여기 한 줄만 추가한다. */
export const MACRO_SECTORS: MacroSector[] = [
  rates,
  liquidity,
  credit,
  fiscal,
  inflation,
  jobs,
  fx,
  commodity,
  consumer,
  production,
  supply,
  capex,
  housing,
  semi,
  leaders,
];

export const MACRO_GROUPS: MacroGroup[] = MACRO_SECTORS.map((s) => s.group).sort(
  (a, b) => a.order - b.order,
);

export const MACRO_INDICATORS: MacroIndicator[] = MACRO_SECTORS.flatMap((s) => s.indicators);

/**
 * 정의 검증. 깨진 정의는 **조용히 반쯤 동작하지 않고** 목록으로 드러난다.
 * (볼트의 `sectors.validate()`와 같은 역할 — 테스트가 이 결과를 확인한다.)
 */
export function validateSectors(sectors: MacroSector[] = MACRO_SECTORS): string[] {
  const problems: string[] = [];
  /**
   * ⭐ 섹션·계기판 게이트(2026-11-25 · ⑥). 섹션이 있는 묶음은 모든 지표가 정확히 한 섹션에 — 빠지면 화면에서 조용히 사라지고,
   *   두 번이면 같은 카드가 두 번 나온다. 계기판 키도 그 묶음 안에 있어야 한다.
   */
  for (const s of sectors) {
    const own = new Set(s.indicators.map((i) => i.key));
    if (s.group.sections) {
      const seen = new Map<string, number>();
      for (const sec of s.group.sections) for (const k of sec.keys) seen.set(k, (seen.get(k) ?? 0) + 1);
      for (const k of own) if (!seen.has(k)) problems.push(`${s.group.key}: 지표 ${k}가 어느 섹션에도 없다`);
      for (const [k, n] of seen) {
        if (!own.has(k)) problems.push(`${s.group.key}: 섹션에 없는 지표 ${k}`);
        if (n > 1) problems.push(`${s.group.key}: 지표 ${k}가 섹션 ${n}곳에 있다`);
      }
    }
    if (s.group.dashboard) {
      if (s.group.dashboard.length > 6) problems.push(`${s.group.key}: 계기판은 6개까지`);
      for (const k of s.group.dashboard) if (!own.has(k)) problems.push(`${s.group.key}: 계기판에 없는 지표 ${k}`);
    }
  }
  const seenGroups = new Set<string>();
  const seenOrders = new Set<number>();
  const seenKeys = new Set<string>();

  for (const s of sectors) {
    if (seenGroups.has(s.group.key)) problems.push(`묶음 키 중복: ${s.group.key}`);
    seenGroups.add(s.group.key);

    // ⚠ 순서가 겹치면 정렬이 흔들려 **화면마다 묶음 차례가 달라진다.**
    if (seenOrders.has(s.group.order)) problems.push(`묶음 순서 중복: ${s.group.key}`);
    seenOrders.add(s.group.order);

    if (s.indicators.length === 0) problems.push(`${s.group.key}: 지표가 없다`);

    for (const i of s.indicators) {
      if (seenKeys.has(i.key)) problems.push(`지표 키 중복: ${i.key}`);
      seenKeys.add(i.key);

      if (i.group !== s.group.key) {
        problems.push(`${i.key}: 섹터 파일(${s.group.key})과 group(${i.group})이 다르다`);
      }
      if (i.source !== "MANUAL" && i.source !== "DERIVED" && !i.sourceId) {
        problems.push(`${i.key}: 자동 수집인데 소스 ID가 없다`);
      }
      if (i.source === "MANUAL" && i.sourceId) {
        problems.push(`${i.key}: 수동 지표에 소스 ID가 있다`);
      }

      /**
       * ⚠ 파생 계열의 게이트. 파생은 성분이 조용히 빠져도 **선이 그려진다** —
       *   정의가 깨진 채로 반쯤 동작하는 것을 가장 하기 쉬운 종류라 여기서 막는다.
       */
      if (i.source === "DERIVED") {
        if (i.sourceId) problems.push(`${i.key}: 파생 지표에 소스 ID가 있다`);
        if (!i.derived) problems.push(`${i.key}: 파생인데 합성 규칙(derived)이 없다`);
        // 성분이 하나면 파생이 아니라 별칭이다. 이름만 다른 같은 계열을 만들지 않는다.
        // ⚠ 예외는 값을 바꾸는 합성뿐이다 — 실현변동성은 성분이 **정확히 하나**이고 창이 있어야 한다.
        if (i.derived?.op === "realizedVolBp") {
          if (i.derived.from.length !== 1) problems.push(`${i.key}: 실현변동성의 성분은 하나여야 한다`);
          if (!i.derived.window || i.derived.window < 2) problems.push(`${i.key}: 실현변동성에 창(window)이 없다`);
        } else if (i.derived?.op === "ratioPct") {
          // ⚠ 비율은 분자와 분모, **정확히 둘**이다. 셋을 적으면 무엇을 무엇으로 나눈 값인지 읽을 수 없다.
          if (i.derived.from.length !== 2) problems.push(`${i.key}: 비율(ratioPct)의 성분은 둘이어야 한다`);
        } else if (i.derived && i.derived.from.length < 2) {
          problems.push(`${i.key}: 파생인데 성분이 ${i.derived.from.length}개다`);
        }
        if (i.derived && i.derived.carryDays <= 0) {
          problems.push(`${i.key}: 파생의 carryDays가 없다 — 낡은 성분이 무한히 따라온다`);
        }
        /**
         * ⚠ 성분은 **자기 변환을 이미 거친 값**으로 합성된다(`derived.ts` 머리말).
         *   파생 자체에 또 변환을 걸면 두 번 적용된다 — 볼트 사양서가 경고한 이중 적용이다.
         */
        if (i.transform !== "level") {
          problems.push(`${i.key}: 파생은 transform이 level이어야 한다(변환 이중 적용)`);
        }
      } else if (i.derived) {
        problems.push(`${i.key}: 파생이 아닌데 합성 규칙(derived)이 있다`);
      }
      // ⚠ 연율은 월간 지수 원값에서만 뜻이 있다 — %로 오는 계열·파생·분기 계열에 걸면 조용히 틀린 숫자가 된다.
      if (i.annualized && (i.transform !== "yoy" || i.freq !== "m" || i.source === "DERIVED" || i.source === "MANUAL")) {
        problems.push(`${i.key}: 연율(annualized)은 월간 지수(transform yoy · freq m · 자동 수집)에만 붙인다`);
      }
      // ⚠ 52주 저점 대비는 bp(= %p × 100)로 적는다 — %p가 아닌 지표에 걸면 100배가 조용히 어긋난다.
      if (i.fromLow52w && (i.unit !== "%p" || i.freq !== "d")) {
        problems.push(`${i.key}: 52주 저점 대비(fromLow52w)는 %p 단위 일간 지표에만 붙인다`);
      }
      if (i.rank52w && i.freq !== "d") {
        problems.push(`${i.key}: 1년 백분위(rank52w)는 일간 지표에만 붙인다`);
      }
      if (i.topDays52w && i.freq !== "d") {
        problems.push(`${i.key}: 최근 1년 큰 날(topDays52w)은 일간 지표에만 붙인다`);
      }
      if (i.balanceTrend && (i.transform !== "levelB" || i.freq !== "d")) {
        problems.push(`${i.key}: 잔액 변화(balanceTrend)는 일간 잔액(transform levelB)에만 붙인다`);
      }
      if (!/^https:\/\//.test(i.url)) problems.push(`${i.key}: 출처 링크가 없다`);
      if (!i.what || !i.why || !i.read) problems.push(`${i.key}: 초보자 설명(3줄)이 비었다`);

      /**
       * ⚠ 볼트 인수인계 사양서 §2-1의 게이트를 그대로 옮겼다.
       *    "정의가 깨졌으면 조용히 반쯤 동작하지 않는다."
       */
      if (!isMacroLayer(i.layer)) problems.push(`${i.key}: 레이어(L0~L6)가 없거나 모르는 값이다`);

      // 해석이 뒤집히는 지표에 뒤집히는 조건이 없으면, 그 지표는 읽는 사람을 속인다.
      if (i.type === "capacity_remaining" && !i.stateDependency?.trim()) {
        problems.push(`${i.key}: capacity_remaining인데 stateDependency가 비었다`);
      }

      // 예외를 근거 없이 늘리는 것이 신선도 기능을 죽이는 가장 빠른 길이다.
      if (i.staleDays !== undefined && !i.staleWhy?.trim()) {
        problems.push(`${i.key}: staleDays를 줬는데 근거(staleWhy)가 없다`);
      }
      if (i.staleWhy && i.staleDays === undefined) {
        problems.push(`${i.key}: staleWhy만 있고 staleDays가 없다`);
      }
    }
  }

  /**
   * 성분이 실제로 있는가. ⚠ 없는 키를 성분으로 적으면 파생은 **조용히 빈 선**이 된다
   * (`composeDerived`가 빈 배열을 낸다). 빈 화면은 고장과 구분되지 않으므로 여기서 잡는다.
   */
  const all = sectors.flatMap((s) => s.indicators);
  const byKey = new Map(all.map((i) => [i.key, i]));
  for (const i of all) {
    if (!i.derived) continue;
    for (const from of i.derived.from) {
      const part = byKey.get(from);
      if (!part) {
        problems.push(`${i.key}: 성분 ${from}이(가) 없다`);
        continue;
      }
      // 파생의 파생은 허용하지 않는다 — 신선도가 어디서 오는지 따라가기 어려워진다.
      if (part.source === "DERIVED") {
        problems.push(`${i.key}: 성분 ${from}도 파생이다 — 파생의 파생은 만들지 않는다`);
      }
    }
  }

  return problems;
}

export function findMacroGroup(key: string): MacroGroup | undefined {
  return MACRO_GROUPS.find((g) => g.key === key);
}

export function orderedMacroGroups(): MacroGroup[] {
  return MACRO_GROUPS;
}

export function findIndicator(key: string): MacroIndicator | undefined {
  return MACRO_INDICATORS.find((i) => i.key === key);
}

export function indicatorsByGroup(group: MacroGroupKey): MacroIndicator[] {
  return (MACRO_SECTORS.find((s) => s.group.key === group)?.indicators ?? [])
    .slice()
    .sort((a, b) => a.order - b.order);
}

/** 침체 시그널로 쓰는 지표 — 홈과 허브 맨 위에 나온다. */
export const RECESSION_SIGNAL_KEYS = ["t10y2y", "sahm", "hy_spread", "ism_mfg", "vix"] as const;

export function recessionSignalIndicators(): MacroIndicator[] {
  return RECESSION_SIGNAL_KEYS.map((k) => findIndicator(k)).filter(
    (i): i is MacroIndicator => !!i,
  );
}

/** 홈 요약에 올리는 대표 지표. */
export function headlineIndicators(): MacroIndicator[] {
  return MACRO_INDICATORS.filter((i) => i.headline);
}

/**
 * 서버가 직접 가져올 수 있는 지표(FRED·Yahoo·ECOS·NAVER·IMF·DEFILLAMA). MANUAL·DERIVED·TREASURY는 제외.
 * ⚠ IMF(2026-09-26)는 워커에서 받는다 — 재무부처럼 막히면 같은 이유로 여기서 빼고 GitHub Actions로 옮긴다(`lib/macro/imf.ts`는 D1을 부르지 않는다).
 * ⚠ 파생을 빼는 이유: 받아 올 시리즈가 애초에 없다. 넣으면 수집기가 매번 실패를 기록한다.
 * ⚠ **TREASURY를 빼는 이유(2026-09-16, S2-c)**: 워커 → treasury.gov가 525·시간 초과로 막혀
 *   2026-09-13부터 **매 수집마다 네 계열이 전부 실패**했다. 고칠 수 없는 실패를 매일 기록하면
 *   실패 목록 자체가 잡음이 되어, 진짜 고장이 묻힌다. 이 넷은 GitHub Actions가 받아 D1에 넣는다
 *   (`.github/workflows/scheduled-data.yml` · `scripts/treasury-daily.mjs`) — 결과는 `MacroIngest`에
 *   `trigger = GITHUB_TREASURY`로 남아 관리자 화면에 그대로 보인다.
 * ⚠ 워커에서 다시 열리면 이 줄만 되돌리면 된다 — 받는 코드(`lib/macro/treasury-fetch.ts`)는 그대로 있다.
 */
export function autoIndicators(): MacroIndicator[] {
  return MACRO_INDICATORS.filter(
    (i) => i.source !== "MANUAL" && i.source !== "DERIVED" && i.source !== "TREASURY",
  );
}

/** 다른 지표를 합성해 만드는 지표. 값이 DB에 없고 읽을 때 계산된다. */
export function derivedIndicators(): MacroIndicator[] {
  return MACRO_INDICATORS.filter((i) => i.source === "DERIVED");
}

/**
 * 주어진 키 목록에 **파생의 성분 키를 더한다.**
 *
 * ⚠ 파생은 DB에 자기 행이 없다. 성분을 같이 읽지 않으면 화면이 조용히 빈 선을 그린다.
 *   시계열을 골라 읽는 곳(그룹 상세·겹쳐 보기)은 반드시 이걸 통과시킬 것.
 */
export function withDerivedComponents(keys: string[]): string[] {
  const out = [...keys];
  for (const key of keys) {
    const indicator = findIndicator(key);
    for (const from of indicator?.derived?.from ?? []) {
      if (!out.includes(from)) out.push(from);
    }
  }
  return out;
}

/** 손으로 넣어야 하는 지표. 관리자 화면이 이 목록으로 입력 폼을 만든다. */
export function manualIndicators(): MacroIndicator[] {
  return MACRO_INDICATORS.filter((i) => i.source === "MANUAL");
}

/**
 * **AI가 옮겨 적어도 되는** 지표 — 수동이면서 **침체 판정에 들어가지 않는 것**.
 *
 * ⚠ 개발요구서 v2가 「이 숫자들을 AI로 채우지 않는다 — 침체 시그널 판정에 그대로 들어간다」고
 *   정해 두었는데, 화면은 수동 지표 **전부**를 고를 수 있게 하고 있었다(2026-09-13 발견).
 *   `ism_mfg`는 「50 미만 위축 · 45 미만 침체」 규칙을 달고 있어서, 모델이 옮겨 적은 한 점이
 *   그대로 침체 신호를 뒤집을 수 있었다. **규칙을 글이 아니라 코드가 지키게** 옮겼다.
 *
 * ⚠ 전사가 틀리는 방식이 문제다 — 인용문 대조를 통과해도 **엉뚱한 달·엉뚱한 표**의 숫자일
 *   수 있다. 값이 그럴듯하면 사람도 못 잡는다. 판정에 들어가는 숫자는 그 위험을 지지 않는다.
 */
export function aiExtractIndicators(): MacroIndicator[] {
  return MACRO_INDICATORS.filter((i) => i.source === "MANUAL" && !i.signal);
}

export { MACRO_LAYERS, MACRO_LAYER_LIST, layerDef } from "./layers";
