/**
 * 배당주 인컴 설계 — 데이터 모델(1번 조각 · 2026-12-24).
 *
 * 원본: muse가 만든 `holdings-dividend-selection-model.xlsx`(기준일 2026-12-24 · 58개).
 * 변환: `scripts/income-design/xlsx_to_json.py` → `data/income-design/model.json`(⚠ 공개 저장소라 커밋하지 않는다).
 *
 * ⚠ 빈칸은 `null`이다. **0이 아니다**(미확인). 계산은 null을 분모에서 빼고, 뺀 비중을 함께 돌려준다.
 * ⚠ 기업명이 식별자다. `stockCode`는 나중에 채울 자리(지금은 전부 null).
 */

export type Sector = "금융지주" | "대형 일반지주" | "소비재·식품·패션" | "산업재·소재·자동차부품";
export const SECTORS: readonly Sector[] = ["금융지주", "대형 일반지주", "소비재·식품·패션", "산업재·소재·자동차부품"];

/** 포트폴리오 규칙이 보는 위험 묶음 — 섹터와 다를 수 있다(현대지에프홀딩스 = 유통). */
export type Bucket = "금융지주" | "대형 일반지주" | "소비재·식품·유통" | "산업재·소재 위성";

export type Verdict = "핵심 후보" | "통과" | "주의" | "제외";
export type Reliability = "높음" | "보통" | "낮음";

/** 7개 항목 키 — 엑셀 「모델_가중치」 순서. */
export type ScoreKey = "dividend" | "stability" | "growth" | "valuation" | "valueUp" | "liquidityGovernance" | "flow";
export const SCORE_KEYS: readonly ScoreKey[] = ["dividend", "stability", "growth", "valuation", "valueUp", "liquidityGovernance", "flow"];
export const SCORE_LABELS: Record<ScoreKey, string> = {
  dividend: "배당수익률·지속성",
  stability: "재무안정성",
  growth: "2027 성장성",
  valuation: "저평가",
  valueUp: "밸류업 실행력",
  liquidityGovernance: "포트폴리오·유동성·지배구조",
  flow: "수급·실적 모멘텀·오버행",
};

export type Weights = Record<ScoreKey, number>;

/** 자사주 발표 유형 — ⚠ 「보유 자사주 소각」은 새 매수 수요가 아니다(수급 효과를 과대평가하지 않는다). */
export type BuybackType = "신규 장내매입" | "보유 자사주 소각" | "둘 다" | "없음·미확인";

export interface RiskInput {
  foreign5d: number | null;
  foreign20d: number | null;
  inst5d: number | null;
  inst20d: number | null;
  foreignOwnership: number | null;
  foreignOwnershipChg20d: number | null;
  buybackType: BuybackType | null;
  newBuybackEok: number | null;
  /** 신규 매입 또는 소각 주식이 발행주식에서 차지하는 비율 */
  buybackShareRatio: number | null;
  buybackStart: string | null;
  buybackEnd: string | null;
  buybackProgress: number | null;
  cancelStatus: "확정" | "계획" | null;
  remainingPromiseEok: number | null;
  insiderSale: "매도-일반" | "매도-사유명확·지분유지" | null;
  insiderSaleNote: string | null;
  earningsSurprise: string | null;
  earningsNote: string | null;
  nextQuarterLoss: string | null;
  outlook2027: "상향" | "유지" | "하향" | "미확인" | null;
  keySubsidiary: string | null;
  subsidiaryDependence: number | null;
  navSensitivity: string | null;
  navDirectHit: string | null;
  oneOffProfit: string | null;
  macroSensitivity: string | null;
  dividendCut: string | null;
  /** 0~100 입력값. 엑셀은 미확인 종목에 중립 60을 넣어 두었다. */
  flowScore: number | null;
  riskAsOf: string | null;
  riskSourceUrl: string | null;
  reliability: Reliability;
}

/**
 * 시스템이 자동으로 모은 원자료(S1 · 볼트 `fetch-income-data.py` · 2026-12-24).
 * ⚠ 엑셀 입력값과 섞지 않는다 — 같은 이름의 값이라도 기준이 다르다(배당수익률: 여기는 **최근 결산**, 엑셀은 2027E).
 * 단위: 수익률·비율은 소수(0.035 = 3.5%), 금액은 억원, 수급은 백만원.
 */
export interface AutoMetrics {
  price: number | null;
  priceAsOf: string | null;
  marketCapEok: number | null;
  /** 최신일 하루치. ⚠ 대체거래소 몫이 섞여 있어 아래 20일 평균과 견주지 않는다 */
  tradingValueEok: number | null;
  /** 거래소 20거래일 평균 거래대금(억원 · 종가×거래량). 옛 실행에는 없다 */
  tradingValue20?: { avgEok: number; from: string; to: string } | null;
  per: number | null;
  fper: number | null;
  pbr: number | null;
  dividendYieldTrailing: number | null;
  dpsTrailing: number | null;
  epsGrowthNext: number | null;
  /** 외국인·기관 20영업일 순매수(백만원) */
  flow20: { foreignM: number | null; instM: number | null; from: string | null; to: string | null } | null;
  errors: string[];
}

/**
 * DART 원자료(S2 · 볼트 `fetch-income-dart.py` · 2026-12-25). 단위: 비율 소수 · DPS 원 · 금액 억원(buyback) / 원(재무).
 * ⚠ DPS는 최근 액면 기준으로 맞춘 값이다(액면분할이 배당 축소로 보이지 않게) — 맞춘 해는 faceAdjustedYears.
 */
/**
 * 금융지주 건전성(2026-12-25 · 볼트 `income_bank.py`) — DART 정기보고서 원문의 **그룹** 값. 비율은 소수.
 * ⚠ `kind`가 다르면 자본비율의 자가 다르다: bank = BIS 총자본비율 · nonbank = 필요자본 대비 자기자본비율(100%가 최저). 서로 비교하지 않는다.
 * ⚠ 회사마다 싣는 항목이 달라 null이 흔하다. 은행 자회사 값으로 대신하지 않는다.
 */
export interface BankHealth {
  kind: "bank" | "nonbank";
  capital: number | null;
  /** 직전 연말 */
  capitalPrev: number | null;
  /** 보통주자본비율(CET1) */
  cet1: number | null;
  cet1Prev: number | null;
  /** 고정이하여신비율(부실채권 비율) */
  npl: number | null;
  nplPrev: number | null;
  /** 최근 분기가 잠정치인가 */
  provisional: boolean;
  /** 「2026.09」 */
  reportPeriod: string;
}

/**
 * 은행지주 자본비율과 요구 수준(2026-12-26 · 볼트 `_data/fss-bank-capital.json`) — 금융감독원 분기 발표. 비율은 소수.
 * ⚠ DART 값(`BankHealth`)과 조금 다를 수 있다(둘 다 잠정). 7곳을 같은 표로 보려고 이 값을 쓴다.
 */
export interface BankCapital {
  /** 기준 분기 말 「2026-09」 */
  asOf: string;
  provisional: boolean;
  cet1: number;
  tier1: number;
  total: number;
  /** 완충자본을 포함한 요구 수준 */
  reqCet1: number;
  reqTier1: number;
  reqTotal: number;
  publishedAt: string;
  src: string;
  url: string;
}

export interface DartMetrics {
  dividend: {
    fy: number;
    dps: Record<string, number>;
    faceAdjustedYears: number[] | null;
    payoutRatio: number | null;
    yieldDart: number | null;
    cutYears: number[];
    noCutStreak: number;
  } | null;
  finance: {
    fy: number;
    basis: string;
    debtRatio: number | null;
    roe: number | null;
    niToOp: number | null;
    netIncome: number | null;
    opIncome: number | null;
  } | null;
  lastQuarter: { fy: number; q: number; netIncome: number; loss: boolean } | null;
  majorHolder: { pct: number | null; topName: string | null } | null;
  buyback: { count: number; amountEok: number | null; items: { date: string | null; amountEok: number | null; method: string | null }[] } | null;
  disclosures: { cancel: string[]; valueUp: string[]; dividendDecision: string[]; disposal: string[] } | null;
  insider90d: { netShares: number; sellReports: number; buyReports: number } | null;
  /** 금융지주만. 옛 실행에는 없다 */
  bank?: BankHealth | null;
  errors: string[];
}

export interface Company {
  name: string;
  /** 자동 수집 원자료 — 아직 수집 전이면 없다 */
  auto?: AutoMetrics | null;
  /** DART 원자료 — 아직 수집 전이면 없다 */
  dart?: DartMetrics | null;
  /** 은행지주만. 옛 실행에는 없다 */
  bankCapital?: BankCapital | null;
  stockCode: string | null;
  sector: Sector;
  coreBusiness: string | null;
  marketCapEok: number | null;
  /** ⚠ 추정치(E) */
  growth2027: number | null;
  /** ⚠ 추정치(E) — 예상 DPS(원) */
  dps: number | null;
  /** ⚠ 추정치(E) — 예상 현금배당수익률 */
  dividendYield: number | null;
  totalShareholderYield: number | null;
  pbr: number | null;
  navDiscount: number | null;
  roe: number | null;
  stabilityNote: string | null;
  valueUpNote: string | null;
  riskNote: string | null;
  sourceUrl: string | null;
  asOfNote: string | null;
  /** 0~100 입력값(수급은 risk.flowScore) */
  scores: Omit<Record<ScoreKey, number>, "flow">;
  risk: RiskInput;
}

/** 추정치 표시가 붙는 필드 — 화면이 이 목록으로 「E」를 단다. */
export const ESTIMATE_FIELDS: readonly (keyof Company)[] = ["growth2027", "dps", "dividendYield"];

export interface ModelParams {
  cashYieldHurdle: number;
  penaltyCap: number;
  pJointSelling: number;
  pForeignSellInstAbsorb: number;
  pInsiderSale: number;
  pInsiderSaleClear: number;
  pNextQuarterLoss: number;
  pOutlookDown: number;
  pDependence70: number;
  pDependence50: number;
  pNavDirectHit: number;
  pOneOff: number;
  pCancelOnlySmallBuy: number;
  pDividendCut: number;
  coreMin: number;
  passMin: number;
  cautionMin: number;
  stabilityExclude: number;
  liquidityExclude: number;
  finMin: number;
  finMax: number;
  singleMax: number;
  largeMin: number;
  largeMax: number;
  consumerMin: number;
  consumerMax: number;
  industrialMin: number;
  industrialMax: number;
  minCount: number;
  maxCount: number;
  rebalanceSingle: number;
  rebalanceFin: number;
  totalReturnTarget: number;
  weightedPenaltyWarn: number;
  [k: string]: number;
}

export interface PortfolioHolding {
  name: string;
  weightPct: number;
  role?: string | null;
}

export interface ModelPortfolio {
  key: string;
  title: string;
  summary: string | null;
  strengths: string | null;
  weaknesses: string | null;
  holdings: PortfolioHolding[];
}

export interface GrowthScenarioInput {
  label: string;
  initialYield: number;
  dpsGrowth: number | null;
  buybackEffect: number | null;
  valuationChange: number | null;
}

export interface IncomeModel {
  meta: {
    modelAsOf: string;
    sourceFile: string;
    sha256: string;
    convertedAt: string;
    companyCount: number;
    /** D1에서 읽었을 때: 배치 실행 id · 적재 시각 · 자동 수집 시각 */
    runId?: string;
    collectedAt?: string;
    autoFetchedAt?: string | null;
    dartFetchedAt?: string | null;
  };
  weights: Weights;
  params: ModelParams;
  companies: Company[];
  portfolios: ModelPortfolio[];
  portfolioExclusionNote: string | null;
  growthScenarios: GrowthScenarioInput[];
  sources: { title: string; url: string; asOf: string | null; usedFor: string | null }[];
  sourceNotes: string[];
  /** 엑셀이 계산한 값 — 웹 계산과 대조하는 데만 쓴다(화면에 그대로 내지 않는다). */
  excel?: unknown;
}
