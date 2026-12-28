/**
 * 거시 지표의 타입 — 정의만 둔다(값은 `sectors/*.ts`).
 *
 * 타입을 따로 뺀 이유: 섹터 파일과 레지스트리가 서로를 import하면 순환이 생긴다.
 * 볼트의 인수인계 사양서(`05_Methodology/섹터 분석 파이프라인`)의 데이터 계약을 옮겨 온
 * 것이고, 이름도 되도록 그쪽을 따랐다(같은 걸 다르게 부르면 대조가 안 된다).
 */

import type { MacroIndicatorType, MacroLayer } from "./layers";
import type { ReleaseFreq } from "./freshness";
import type { MacroDerived } from "./derived";

export type MacroGroupKey =
  | "rates"
  | "liquidity"
  /** 신용·자금 — 연준 밖에서 만들어지는 민간 신용과 자금 조달 비용(2026-09-14, R2a) */
  | "credit"
  /** 재정·국채 — 정부가 얼마나 빌려 쓰고 그 이자를 감당하는가(2026-09-20, GCRM P1 재정우위) */
  | "fiscal"
  | "fx"
  | "commodity"
  | "inflation"
  | "jobs"
  | "consumer"
  | "production"
  /** 생산성·공급 — 수요 축소가 아니라 공급 확대로 물가를 흡수할 수 있는가(2026-09-14) */
  | "supply"
  /** 투자·자본형성 — 기업이 미래 생산능력에 쓰는 돈(2026-09-14, R2b-1) */
  | "capex"
  | "housing"
  | "semi"
  /** ⚠ 시장 가격 계열(섹터 ETF)이다. 침체 신호 판정에 쓰지 않는다 — sectors/leaders.ts 참고 */
  | "leaders";

export type MacroGroup = {
  key: MacroGroupKey;
  /** 화면 제목 */
  name: string;
  emoji: string;
  /** 이 묶음이 답하는 질문 — 카드 제목 밑에 그대로 쓴다 */
  question: string;
  /** 초보자용 한 문단. 검색 결과에 노출되는 설명이기도 하다(SEO). */
  intro: string;
  order: number;
  /**
   * ⭐ 긴 묶음을 질문별 섹션으로 나눈다(2026-11-25 · 물가 압력 탭 ⑥). 없으면 지금처럼 한 줄 목록.
   * ⚠ 섹션이 있으면 묶음의 **모든 지표가 정확히 한 섹션**에 들어가야 한다(`validateSectors`) — 새 지표를 넣고 섹션을 잊으면
   *   화면에서 조용히 사라진다.
   */
  sections?: MacroGroupSection[];
  /** ⭐ 맨 위 계기판 타일(지표 키 · 최대 6개) — 값 · 3개월 연율(있으면) · 기준일 */
  dashboard?: string[];
};

export type MacroGroupSection = {
  /** 앵커 id(`sec-<key>`) — 영문 고정 */
  key: string;
  /** 섹션 질문(제목) */
  title: string;
  /** 바로가기 칩의 짧은 이름 — 칩 여섯이 데스크톱 한 줄에 들어가게(2026-11-25 육안 확인: 긴 제목은 넘쳤다) */
  chip: string;
  /** 한 줄 설명 */
  note?: string;
  /** 이 섹션의 지표 키 — 화면 순서 그대로 */
  keys: string[];
  /** 섹션에 붙는 계산 카드·링크(지표가 아닌 것) */
  extra?: "oil-passthrough" | "yield-decomp-link";
};

/**
 * FRED·Yahoo·ECOS는 서버가 직접 가져온다. MANUAL은 **공식 무료 API가 없어** 관리자가 손으로
 * 넣는다. DERIVED는 받아 오지 않는다 — 다른 지표를 합성해 읽을 때 만든다(`lib/macro/derived.ts`).
 *
 * ⚠ 파생을 자동 수집 목록에 넣으면 수집기가 있지도 않은 시리즈를 부르러 간다.
 *   `autoIndicators()`가 빼는 이유다.
 * ⚠ **MANUAL은 마지막 수단이다.** 손으로 넣기로 한 지표는 결국 안 들어간다 —
 *   2026-09-05 확인 결과 수동 지표 일곱 개에 **값이 한 점도 없었다.** 새 지표를 MANUAL로
 *   둘 때는 "왜 자동이 불가능한가"를 `sourceLabel`에 적는다(라이선스·유료 등).
 * ⚠ `NAVER`는 컨센서스 기반 「추정PER」처럼 **공표 시계열이 없는 값**을 오늘 시점으로 재는
 *   자리다. 과거를 소급할 수 없고 관측일부터 하루씩 쌓인다.
 * ⚠ `ECOS`는 한국은행 오픈API다. **인증키(`ECOS_API_KEY`)가 필요**하고, 키가 없으면
 *   그 지표만 실패로 남는다(조용히 건너뛰지 않는다).
 */
/**
 * ⚠ `TREASURY`(2026-09-14, R2b-2) — 미 재무부 Fiscal Data API(무료·키 없음). `sourceId`는 `데이터셋:필드` 꼴이고,
 *   해석 규칙(TIPS 제외 · 재발행 포함 · "null"은 결측)은 `lib/macro/treasury.ts`에 있다. 알 수 없는 `sourceId`는 수집기가 **던진다**.
 */
/**
 * ⚠ `IMF`(2026-09-26) — IMF 데이터 포털 SDMX(무료·키 없음). `sourceId`는 `데이터플로:시리즈키` 꼴이고
 *   해석은 `lib/macro/imf.ts`에 있다. 알 수 없는 `sourceId`는 수집기가 **던진다**.
 */
/**
 * ⚠ `DEFILLAMA`(2026-09-26) — DefiLlama 스테이블코인 API(무료·키 없음). 해석은 `lib/macro/defillama.ts`.
 */
export type MacroSource =
  | "FRED"
  | "YAHOO"
  | "ECOS"
  | "NAVER"
  | "TREASURY"
  | "IMF"
  | "DEFILLAMA"
  | "MANUAL"
  | "DERIVED";

export type { MacroLayer, MacroIndicatorType } from "./layers";
export type { ReleaseFreq } from "./freshness";
export type { MacroDerived } from "./derived";

/**
 * 원본 시계열을 화면 값으로 바꾸는 방법.
 * - `level`    원값 그대로
 * - `yoy`      전년 동월 대비 %
 * - `mom`      전월 대비 %
 * - `momdiff`  전월 대비 증감(원단위) — 고용자 수처럼 "몇 명 늘었나"
 * - `levelK`   원값을 1,000으로 나눠 천 단위로
 * - `levelM`   원값을 1,000,000으로 나눈다 — ⚠ FRED가 **백만 달러 단위**로 주는 계열
 *              (연준 총자산 WALCL 등)을 조 달러로 읽기 위한 것이다. 같은 유동성 블록에서
 *              어떤 계열은 십억, 어떤 계열은 백만으로 오기 때문에 **단위를 맞추지 않으면
 *              합계·비교가 조용히 1000배 틀린다.**
 * - `levelB`   원값을 10억으로 나눈다 — **달러 단위**로 오는 계열(스테이블코인 잔액)을 십억 달러로 읽는다.
 * - `price100` 100에서 뺀다 — ⚠ **금리 선물**의 관례다. 30일 연방기금 선물은 가격 96.14로
 *              거래되고 그 뜻은 「그 달 평균 실효금리 3.86%」다. 원값(가격)을 저장하고
 *              여기서 금리로 바꾼다(`lib/macro/fedfutures.ts`가 같은 식을 쓴다).
 */
export type MacroTransform =
  | "level"
  | "yoy"
  | "mom"
  | "momdiff"
  | "levelK"
  | "levelM"
  | "levelB"
  | "price100";

/** 침체 시그널 판정 규칙. `op`는 "위험한 방향". */
export type MacroSignalRule = {
  op: "lt" | "gt";
  /** 주의 임계값 */
  warn: number;
  /** 경고 임계값 */
  alert: number;
  /** 사람이 읽는 규칙 문장 */
  rule: string;
};

export type MacroIndicator = {
  /** ⚠ DB 키. 이름이 바뀌어도 이 값은 바꾸지 않는다(시계열이 통째로 끊긴다). */
  key: string;
  name: string;
  group: MacroGroupKey;
  source: MacroSource;
  /** FRED 시리즈 ID 또는 Yahoo 심볼. MANUAL·DERIVED면 없다. */
  sourceId?: string;
  /**
   * 파생 계열의 합성 규칙. `source: "DERIVED"`면 필수다.
   * ⚠ 성분은 **각자의 `transform`을 거친 표시 단위**로 합성된다(`derived.ts` 머리말).
   *   여기에 단위 환산을 또 적지 않는다 — 같은 판단이 두 곳에 생기면 1000배가 어긋난다.
   */
  derived?: MacroDerived;
  transform: MacroTransform;
  /**
   * 인과 레이어 L0~L6 — **메커니즘상의 위치**다(`lib/macro/layers.ts`).
   * ⚠ 시간 선행 주장이 아니다. L6이 아래라고 후행한다는 뜻이 아니다.
   */
  layer: MacroLayer;
  /**
   * 지표의 성격. `transform`과 헷갈리지 말 것 —
   * `transform`은 **어떻게 계산해 보여줄까**(yoy·momdiff…), `type`은 **무엇을 재는 숫자인가**다.
   * ⚠ `capacity_remaining`(남은 완충 여력)은 해석이 뒤집히는 종류라
   *    `stateDependency` 없이는 `validateSectors()`가 거부한다.
   */
  type: MacroIndicatorType;
  /** 해석이 뒤집히는 임계 조건. `capacity_remaining`이면 필수. */
  stateDependency?: string;
  /**
   * ⚠ **발표** 주기다(관측 주기가 아니다). 신선도 기한을 여기서 뽑는다.
   *    틀리면 정상 지표가 매일 회색으로 떠서, 회색 자체가 무시된다(`freshness.ts` §1-7).
   */
  freq: ReleaseFreq;
  /** 발표지연이 구조적으로 더 긴 계열의 기한 예외(일). ⚠ `staleWhy` 없이 쓰지 않는다. */
  staleDays?: number;
  /** 예외의 근거. 기관의 실제 릴리스 일정이어야 한다 — 못 대면 과최적화다. */
  staleWhy?: string;
  /**
   * ⭐ 카드에 3·6개월 연율을 한 줄 더 보인다(2026-11-25 · `series.ts` `annualizedChange`).
   * ⚠ 월간 **지수** 원값 + `transform: "yoy"`인 지표만 — 이미 %인 계열에 걸면 틀린 숫자가 된다(`validateSectors`가 막는다).
   */
  annualized?: boolean;
  /**
   * ⭐ 카드에 「52주 저점 대비 +NNbp」 한 줄을 더 보인다(2026-11-29 · `series.ts` `changeFromLow52w`).
   * ⚠ `%p` 단위(가산금리) · 일간 지표만 — bp 환산이 `%p` × 100이라 다른 단위에 걸면 틀린 숫자가 된다(`validateSectors`가 막는다).
   */
  fromLow52w?: boolean;
  /**
   * ⭐ 카드에 「1년 백분위」 한 줄을 더 보인다(2026-12-27 · `series.ts` `rankIn52w`).
   * ⚠ 일간 지표만 — 월간이면 1년이 열두 점뿐이라 백분위라 부를 수 없다(`validateSectors`가 막는다).
   */
  rank52w?: boolean;
  /**
   * ⭐ 카드에 「최근 1년 가장 컸던 날」 셋을 더 보인다(2026-12-28 · `series.ts` `topDays52w`).
   *   평소엔 0 근처이고 며칠만 크게 튀는 이용액용 — 경보 금액을 지어내지 않고 큰 날을 그대로 보여 준다.
   * ⚠ 일간 지표만(`validateSectors`가 막는다).
   */
  topDays52w?: boolean;
  /**
   * ⭐ 카드에 「7일·30일·1년 변화 / 고점 대비」 두 줄을 더 보인다(2026-12-26 · `series.ts` `balanceTrend`).
   * ⚠ 매일 값이 있는 **잔액**(levelB · 일간)에만 — 비율(%)에 걸면 「%의 %」가 된다(`validateSectors`가 막는다).
   */
  balanceTrend?: boolean;
  /** 값 뒤에 붙는 단위 */
  unit: string;
  decimals: number;
  /** 원 출처 링크 — 숫자를 직접 확인할 수 있게 항상 건다 */
  url: string;
  /** 출처 표기 문구 */
  sourceLabel: string;
  /** 이게 뭔가 */
  what: string;
  /** 왜 보나 */
  why: string;
  /** 어떻게 읽나 — ⚠ 읽는 법까지만. 매매 판단으로 넘어가지 않는다. */
  read: string;
  /** 침체 시그널이면 판정 규칙 */
  signal?: MacroSignalRule;
  /**
   * **근월물 선물**인가. 참이면 수집기가 값만 받지 않고 Yahoo의 이름표로 **계약월을 확인**한다.
   *
   * ⚠ 선물의 「근월물」은 달이 바뀌면 **다른 계약**이 된다. 어느 달 계약인지 모르는 가격은
   *   어느 회의의 기대인지도 모르는 값이다 — 그런 값으로 확률을 내면 그럴듯하게 틀린다.
   *   그래서 수집 시점에 **「시세일의 다음 달 계약」임을 확인하고, 아니면 저장하지 않는다**
   *   (`features/macro/ingest.ts`). 읽는 쪽은 그 불변식을 전제로 계약월을 안다.
   */
  frontContract?: boolean;
  /**
   * 근월물 선물의 **몇 달 뒤 계약**을 받나(기본 1 = 「시세일의 다음 달」).
   * ⭐ 2026-12-16: 익월물(`zq_next`)은 2 — 「계약월 = 시세일 + 2달」이 저장 불변식이다. 읽는 쪽도 같은 값으로 계약월을 되짚는다.
   */
  contractOffset?: number;
  /** 홈 요약에 올리는 대표 지표 */
  headline?: boolean;
  order: number;
};

/**
 * 섹터 = 묶음 정의 + 그 안의 지표.
 *
 * ⚠ **섹터 하나는 파일 하나다.** 지표를 늘릴 때 여러 파일을 헤집지 않게 한다
 *    (볼트 사양서 1-1의 규칙을 그대로 따른다 — 흩어져 있으면 하나 추가에 세 곳을 고치게 된다).
 */
export type MacroSector = {
  group: MacroGroup;
  indicators: MacroIndicator[];
};

export const FRED_URL = (id: string) => `https://fred.stlouisfed.org/series/${id}`;
