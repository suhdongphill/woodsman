/**
 * 금리 섹터 — 묶음 정의와 지표를 **이 파일 하나에** 둔다.
 *
 * ⚠ 지표를 더하거나 임계값을 바꿀 때 다른 파일을 건드리지 않는다
 *    (볼트 인수인계 사양서 1-1: 흩어져 있으면 하나 추가에 여러 곳을 고치게 된다).
 *    새 섹터를 만들 때만 `registry.ts`에 한 줄 등록한다.
 */
import { FRED_URL as FRED, type MacroSector } from "../types";

export const sector: MacroSector = {
  group: {
      key: "rates",
      name: "금리",
      emoji: "🏦",
      question: "돈을 빌리는 값이 얼마인가?",
      intro:
        "금리는 모든 자산 가격의 기준점입니다. 금리가 오르면 예금·채권이 매력적이 되고, 같은 이익을 내는 주식의 값어치는 상대적으로 깎입니다. 특히 미 국채 10년물은 전 세계 주식 밸류에이션의 할인율로 쓰여서, 이 숫자가 움직이면 주가가 따라 흔들립니다.",
      order: 1,
    },
  indicators: [
    {
      key: "fed_funds",
      name: "미국 기준금리",
      group: "rates",
      source: "FRED",
      sourceId: "FEDFUNDS",
      transform: "level",
      layer: "L0",
      type: "level",
      freq: "m",
      unit: "%",
      decimals: 2,
      url: FRED("FEDFUNDS"),
      sourceLabel: "FRED · FEDFUNDS (실효금리 월평균)",
      /**
       * ⚠ 2026-09-07 정정. 이 값은 **연준이 정한 목표 범위가 아니라 실효 연방기금금리**의
       * 월평균이다. 목표는 범위(예: 3.50~3.75%)로 발표되고, 실제 거래된 금리가 그 안에서
       * 정해진다. 「연준이 정하는 금리」라고만 적으면 독자가 이 값을 목표 중간값으로 읽는다 —
       * 실제로 그런 오해가 한 번 나왔다. 화면이 하지 않는 일을 한다고 적지 않는다.
       */
      what: "은행끼리 하루짜리 돈을 빌릴 때 **실제로 거래된** 금리의 월평균(실효 연방기금금리)입니다. ⚠ 연준이 발표하는 것은 목표 「범위」이고, 이 값은 그 범위 안에서 시장이 만든 결과입니다.",
      why: "이 금리가 오르면 예금·대출·채권 금리가 줄줄이 따라 오르고, 주식은 상대적으로 매력이 줄어듭니다. 반대로 내리면 위험자산에 돈이 돌아옵니다.",
      read: "올리는 국면인지 내리는 국면인지가 방향이고, 절대 수준보다 '앞으로 어디로 갈까'를 시장이 더 크게 반영합니다. ⚠ 글에 인용할 때는 목표 범위를 그대로 쓰는 편이 정확합니다 — 이 값은 그 범위의 중간값이 아니라 실현된 평균입니다.",
      order: 1,
    },
    {
      key: "kr_policy_rate",
      name: "한국 기준금리",
      group: "rates",
      /**
       * ⚠ 2026-09-05 **수동 → 자동(한국은행 ECOS)으로 바꿨다.**
       *
       * 수동으로 둔 동안 이 지표에는 **값이 한 점도 들어오지 않았다.** 화면은 계속
       * 「수집 전」이었고, 그래서 한미 금리차를 이 사이트에서는 한 번도 볼 수 없었다.
       * 손으로 넣기로 한 지표는 결국 안 들어간다 — dxy(2026-08-22)와 같은 판단이다.
       *
       * `722Y001/0101000` = 통계표 「한국은행 기준금리 및 여수신금리」의 「한국은행 기준금리」.
       * ⚠ 인증키(`ECOS_API_KEY`)가 필요하다. 없으면 이 지표만 실패로 남는다.
       * ⚠ 금통위는 연 8회라 **발표가 없는 달에도 ECOS는 같은 값을 매월 낸다.** 그래서
       *    월간(`m`)으로 받아도 기한초과가 뜨지 않는다.
       */
      source: "ECOS",
      sourceId: "722Y001/0101000",
      transform: "level",
      layer: "L0",
      type: "level",
      freq: "m",
      stateDependency:
        "금통위는 연 8회(약 6주 간격)라 발표가 없는 기간에도 값은 유효하다. 기한초과는 '값이 틀렸다'가 아니라 '회의 결과를 반영했는지 확인하라'는 뜻.",
      unit: "%",
      decimals: 2,
      url: "https://ecos.bok.or.kr/#/Short/07f8f0",
      sourceLabel: "한국은행 ECOS · 722Y001",
      what: "한국은행이 정하는 정책금리입니다. 국내 예금·대출 금리와 원화 유동성이 여기서 갈립니다.",
      why: "미국과의 금리 차이가 벌어지면 원화가 약해지기 쉽습니다. 한국에서 투자한다면 미국 금리만큼이나 중요한 숫자입니다.",
      read: "미국 기준금리와 나란히 놓고 차이(한미 금리차)를 봅니다. 차이가 클수록 환율에 압력이 됩니다.",
      order: 2,
    },
    {
      key: "ust10y",
      name: "미 국채 10년",
      group: "rates",
      source: "FRED",
      sourceId: "DGS10",
      transform: "level",
      layer: "L2",
      type: "level",
      freq: "d",
      unit: "%",
      decimals: 2,
      url: FRED("DGS10"),
      sourceLabel: "FRED · DGS10",
      what: "미국 정부가 10년 동안 돈을 빌리며 주는 이자율입니다. 세계에서 가장 안전하다고 여겨지는 자산의 값입니다.",
      why: "주식의 가치를 계산할 때 미래 이익을 현재로 당겨오는 '할인율'로 쓰입니다. 이 금리가 오르면 특히 먼 미래의 이익을 파는 성장주가 먼저 눌립니다.",
      read: "빠르게 오르는 구간이 주식에 가장 아픕니다. 절대 수준보다 오르는 속도를 봅니다.",
      headline: true,
      order: 3,
    },
    {
      key: "ust2y",
      name: "미 국채 2년",
      group: "rates",
      source: "FRED",
      sourceId: "DGS2",
      transform: "level",
      layer: "L2",
      type: "level",
      freq: "d",
      unit: "%",
      decimals: 2,
      url: FRED("DGS2"),
      sourceLabel: "FRED · DGS2",
      what: "미국 정부가 2년간 돈을 빌리며 주는 이자율입니다.",
      why: "만기가 짧아 '연준이 앞으로 금리를 어떻게 할까'에 대한 시장의 예상을 가장 잘 반영합니다.",
      read: "기준금리보다 낮아지면 시장이 금리 인하를 기대하고 있다는 뜻입니다.",
      order: 4,
    },
    {
      key: "ust30y",
      name: "미 국채 30년",
      group: "rates",
      source: "FRED",
      sourceId: "DGS30",
      transform: "level",
      layer: "L2",
      type: "level",
      freq: "d",
      unit: "%",
      decimals: 2,
      url: FRED("DGS30"),
      sourceLabel: "FRED · DGS30",
      what: "미국 정부가 30년 동안 돈을 빌리며 주는 이자율입니다. 만기가 가장 긴 축입니다.",
      why: "연준이 당장 어떻게 하느냐보다 **재정과 인플레이션을 얼마나 오래 감당할 수 있는가**를 반영합니다. 단기 금리가 내려가는데 이쪽이 오르면, 시장이 정책이 아니라 나라의 빚을 보고 있다는 뜻입니다.",
      read: "2년과 반대로 움직이는 구간을 눈여겨봅니다. 곡선이 가팔라지는(steepening) 국면에서 장기 자산이 먼저 눌립니다.",
      order: 5,
    },
    {
      /**
       * ⚠ **파생 계열.** 값이 DB에 없다 — `ust30y`·`ust2y`를 읽을 때 빼서 만든다.
       *    성분이 하나라도 없으면 그 점은 아예 안 그린다.
       */
      key: "t30y2y",
      name: "30년-2년 금리차 (곡선 기울기)",
      group: "rates",
      source: "DERIVED",
      derived: {
        op: "subtract",
        // ⚠ 첫 번째가 기준 계열이다. 둘 다 일간이라 날짜가 대체로 맞는다.
        from: ["ust30y", "ust2y"],
        // 휴장일 어긋남만 메운다. 넉넉히 잡으면 낡은 값이 조용히 따라온다.
        carryDays: 5,
      },
      transform: "level",
      layer: "L2",
      type: "level",
      freq: "d",
      unit: "%p",
      decimals: 2,
      url: FRED("DGS30"),
      sourceLabel: "FRED · DGS30 − DGS2 (파생)",
      what: "가장 긴 금리에서 가장 짧은 금리를 뺀 값입니다. **수익률 곡선의 기울기**입니다.",
      why: "단기는 연준이 정하고 장기는 시장이 정합니다. 그래서 이 폭은 '정책'과 '나라의 빚·인플레이션 부담'의 거리입니다. 정부가 단기를 높여 기대 인플레이션을 누르면서 장기를 낮추려 해도, 재정 부담이 크면 장기가 안 내려와 폭이 벌어집니다.",
      read: "폭이 벌어지면(가팔라지면) 장기 자산과 리츠·성장주가 먼저 눌립니다. 좁아지면 반대입니다. ⚠ 방향보다 **어느 쪽 끝이 움직여서 그렇게 됐는지**를 함께 봅니다.",
      order: 6,
    },
    {
      key: "t10y2y",
      name: "10년-2년 금리차",
      group: "rates",
      source: "FRED",
      sourceId: "T10Y2Y",
      transform: "level",
      layer: "L2",
      type: "level",
      freq: "d",
      unit: "%p",
      decimals: 2,
      url: FRED("T10Y2Y"),
      sourceLabel: "FRED · T10Y2Y",
      what: "10년 금리에서 2년 금리를 뺀 값입니다. 보통은 오래 빌려줄수록 이자를 더 받으니 플러스입니다.",
      why: "이 값이 마이너스가 되는 것을 '금리 역전'이라 부릅니다. 과거 미국의 침체 앞에서 거의 매번 나타났던, 가장 유명한 선행 신호입니다.",
      read: "0 아래로 내려가면 시장이 앞으로의 경기를 나쁘게 보고 있다는 뜻입니다. 다만 역전에서 실제 침체까지는 보통 1년 안팎의 시차가 있습니다.",
      signal: { op: "lt", warn: 0.2, alert: 0, rule: "0 아래면 금리 역전(경고)" },
      order: 5,
    },
    {
      key: "hy_spread",
      name: "하이일드 스프레드",
      group: "rates",
      source: "FRED",
      sourceId: "BAMLH0A0HYM2",
      transform: "level",
      layer: "L2",
      type: "level",
      freq: "d",
      unit: "%p",
      decimals: 2,
      url: FRED("BAMLH0A0HYM2"),
      sourceLabel: "FRED · BAMLH0A0HYM2",
      what: "신용도가 낮은 기업이 국채보다 얼마나 더 높은 이자를 물어야 돈을 빌릴 수 있는지입니다.",
      why: "돈줄이 막히는 순간 이 값이 먼저 튑니다. 주식보다 빠르게 위험을 알려주는 편입니다.",
      read: "완만히 오르는 것은 정상 범위, 단기간에 급등하면 신용경색 신호로 봅니다.",
      signal: { op: "gt", warn: 4.5, alert: 6, rule: "급등하면 신용경색(4.5%p 주의 · 6%p 경고)" },
      order: 6,
    },
    {
      key: "vix",
      name: "VIX 변동성지수",
      group: "rates",
      source: "FRED",
      sourceId: "VIXCLS",
      transform: "level",
      layer: "L5",
      type: "level",
      freq: "d",
      unit: "",
      decimals: 1,
      url: FRED("VIXCLS"),
      sourceLabel: "FRED · VIXCLS",
      what: "앞으로 30일간 S&P500이 얼마나 출렁일지에 대한 시장의 예상입니다. '공포지수'라 부릅니다.",
      why: "값이 튀는 순간은 대개 이미 팔린 뒤입니다. 공포의 크기를 재는 눈금으로 씁니다.",
      read: "20을 넘으면 불안, 30을 넘으면 공포 구간으로 봅니다. 평온한 구간이 길수록 방심하기 쉽습니다.",
      signal: { op: "gt", warn: 20, alert: 30, rule: "20 넘으면 경계 · 30 넘으면 공포" },
      order: 7,
    },
    {
      key: "real10",
      name: "실질 10년 금리 (TIPS)",
      group: "rates",
      source: "FRED",
      sourceId: "DFII10",
      transform: "level",
      layer: "L2",
      type: "level",
      freq: "d",
      unit: "%",
      decimals: 2,
      url: FRED("DFII10"),
      sourceLabel: "FRED · DFII10",
      what: "물가상승분을 뺀 진짜 금리입니다. 물가연동국채(TIPS)의 수익률로 잽니다.",
      why: "명목 10년물이 올라도 그게 '물가 기대가 올라서'인지 '진짜 돈값이 비싸져서'인지에 따라 주식이 받는 충격이 다릅니다. 금·성장주가 특히 이 숫자에 민감합니다.",
      read: "명목 10년물과 나란히 보세요. 명목은 그대로인데 실질만 오르면 기대인플레가 내려온 것이고, 그 국면이 위험자산에 더 팍팍합니다.",
      order: 8,
    },
    {
      key: "bei10",
      name: "기대 인플레이션 (10년)",
      group: "rates",
      source: "FRED",
      sourceId: "T10YIE",
      transform: "level",
      layer: "L2",
      type: "level",
      freq: "d",
      unit: "%",
      decimals: 2,
      url: FRED("T10YIE"),
      sourceLabel: "FRED · T10YIE",
      what: "채권시장이 앞으로 10년 평균 물가상승률을 얼마로 보고 있는지입니다. 명목금리에서 실질금리를 뺀 값입니다.",
      why: "연준이 보는 '기대가 고정돼 있나'의 대표 숫자입니다. 이게 흔들리면 정책이 바뀝니다. 발표된 물가(CPI)가 과거라면 이건 시장이 매긴 미래입니다.",
      read: "5년물(기대 인플레 5년)과 함께 보면 단기 충격인지 구조적 변화인지가 갈립니다. 2% 부근이 연준 목표와 맞물린 자리입니다.",
      order: 9,
    },
    {
      key: "term_premium",
      /**
       * ⚠ 2026-11-24 정정: 이 시리즈는 **연준 이사회 Kim–Wright(2005) 모형**이다(FRED THREEFYTP10 원문 「Kim and Wright Term Premium」).
       *   9월부터 「ACM(뉴욕 연준)」이라고 잘못 불렀다 — 두 모형은 값이 다르다. 데이터는 그대로, 이름만 바로잡는다.
       */
      name: "10년 텀 프리미엄 (Kim–Wright)",
      group: "rates",
      source: "FRED",
      sourceId: "THREEFYTP10",
      transform: "level",
      layer: "L2",
      type: "level",
      freq: "d",
      staleDays: 14,
      staleWhy:
        "연준 이사회 Kim–Wright 모형 추정치. 일별 계열이지만 FRED 반영이 며칠~한 주 지연된다.",
      unit: "%p",
      decimals: 2,
      url: FRED("THREEFYTP10"),
      sourceLabel: "FRED · THREEFYTP10 (연준 이사회 Kim–Wright 모형)",
      what: "10년을 오래 들고 있는 값으로 투자자가 요구하는 웃돈입니다. 10년물 금리에서 '앞으로의 단기금리 기대'를 빼고 남은 몫입니다.",
      why: "장기금리가 오를 때 그게 경기 기대 때문인지, 그냥 국채를 들고 있기 싫어서인지를 가릅니다. 재정적자·국채 발행 이야기가 나오면 여기가 먼저 움직입니다.",
      read: "마이너스에서 플러스로 올라오는 구간은 '장기채가 예전만큼 안전하게 여겨지지 않는다'는 뜻으로 읽습니다. 추정치라 수정될 수 있고, 모형마다 값이 다릅니다(뉴욕 연준 ACM 모형과는 다른 숫자).",
      order: 10,
    },
    {
      /**
       * ⭐ 2026-11-25 10년물 분해(⑤-2) — Kim–Wright 모형이 맞춘 10년 금리. 「기대 단기금리 평균 = 이 값 − 텀 프리미엄」을
       *   읽을 때 계산한다(`lib/macro/yield-decomp.ts`). FRED 원문 확인: THREEFY10 「Fitted Yield on a 10 Year Zero Coupon Bond」
       *   · 연준 이사회 · 11/25 최신 2026-11-20(4.9522). 텀 프리미엄과 같은 모형·같은 날짜라 짝이 맞는다.
       */
      key: "kw_fitted10",
      name: "10년 적합 금리 (Kim–Wright)",
      group: "rates",
      source: "FRED",
      sourceId: "THREEFY10",
      transform: "level",
      layer: "L2",
      type: "level",
      freq: "d",
      staleDays: 14,
      staleWhy: "연준 이사회 Kim–Wright 모형 추정치. 텀 프리미엄과 같이 FRED 반영이 며칠~한 주 지연된다.",
      unit: "%",
      decimals: 2,
      url: FRED("THREEFY10"),
      sourceLabel: "FRED · THREEFY10 (연준 이사회 Kim–Wright 모형 적합 10년 무이표 금리)",
      what: "Kim–Wright 모형이 국채 금리 곡선에 맞춰 계산한 10년 금리입니다. 실제 10년물(DGS10)과 비슷하지만 같은 값은 아닙니다.",
      why: "이 값에서 텀 프리미엄을 빼면 「시장이 예상하는 앞으로 10년 평균 단기금리」가 나옵니다. 장기금리 움직임이 정책 기대 때문인지 위험 보상 때문인지 가르는 데 씁니다.",
      read: "이 값 자체보다 텀 프리미엄과의 차이(기대 단기금리)가 핵심입니다. /macro의 「10년물 분해」 카드에서 함께 보세요.",
      order: 18,
    },
    {
      /** ⚠ DB 키. 이름이 바뀌어도 바꾸지 않는다. */
      key: "zq_front",
      name: "선물 내재 정책금리 (근월물)",
      group: "rates",
      source: "YAHOO",
      sourceId: "ZQ=F",
      /**
       * ⚠ **원값은 선물 가격**(96.14)이고 화면에 쓰는 값은 금리(3.86%)다. `price100`이
       *   그 변환이다 — 저장은 원값, 계산은 읽을 때(`ingest.ts` 머리말 규칙).
       */
      transform: "price100",
      frontContract: true,
      layer: "L0",
      type: "level",
      freq: "d",
      unit: "%",
      decimals: 3,
      url: "https://finance.yahoo.com/quote/ZQ%3DF/",
      // ⚠ 2026-09-27부터 수집은 별칭 ZQ=F가 아니라 **다음 달 계약 심볼**(예: ZQV26.CBT)로 받는다 — `ingest.ts` fetchFrontContract.
      sourceLabel: "Yahoo · 30일 연방기금 선물 다음 달 계약(ZQ○○.CBT) · 금리 환산은 우리 계산",
      what: "연방기금 선물 근월물이 말하는 **그 계약월의 평균 실효금리 기대치**입니다. 선물 가격 96.14가 곧 금리 3.86%라는 뜻입니다(100 − 가격).",
      why: "기준금리 자체는 이미 일어난 일이고, 이 값은 **사람들이 돈을 걸어 둔 앞날**입니다. 같은 화면의 Taylor 준칙 확률이 「모형이 처방하는 것」이라면 이쪽은 「시장이 거는 것」이고, 둘이 벌어질 때가 볼 만한 때입니다.",
      read: "현재 실효금리보다 높으면 시장이 인상 쪽, 낮으면 인하 쪽에 무게를 둔 것입니다. ⚠ **CME 페드워치가 아닙니다** — 같은 원재료로 우리가 계산한 값이라 소수점이 다를 수 있습니다. ⚠ 그리고 「근월물」은 달이 바뀌면 **다른 계약**이라, 이 선은 월말마다 계약이 갈리는 자리에서 끊깁니다. 한 달 안의 흐름으로 읽으세요.",
      order: 12,
    },
    {
      /**
       * ⚠ DB 키. ⭐ 2026-12-16 추가 — 근월물 안 회의가 월말이라(뒤 날수 < 5) 풀 수 없을 때, 그 회의가 온전히 반영된
       *   이 계약으로 회의 몫을 낸다(`lib/macro/fedfutures.ts` `impliedWithNext`). 12/16 실측: 1월물로 12% · 이 계약(2월물)으로 82%.
       * ⚠ 저장 불변식: **계약월 = 시세일 + 2달**(`contractOffset: 2`). 읽는 쪽도 같은 값으로 계약월을 되짚는다.
       */
      key: "zq_next",
      name: "선물 내재 정책금리 (익월물)",
      group: "rates",
      source: "YAHOO",
      sourceId: "ZQ=F",
      transform: "price100",
      frontContract: true,
      contractOffset: 2,
      layer: "L0",
      type: "level",
      freq: "d",
      unit: "%",
      decimals: 3,
      url: "https://finance.yahoo.com/quote/ZQ%3DF/",
      sourceLabel: "Yahoo · 30일 연방기금 선물 다다음 달 계약(ZQ○○.CBT) · 금리 환산은 우리 계산",
      what: "연방기금 선물 가운데 **근월물 다음 계약**이 말하는 그 계약월의 평균 실효금리 기대치입니다(100 − 가격).",
      why: "다음 FOMC 회의가 근월물 계약월의 마지막 며칠에 붙으면, 근월물 가격에는 그 회의 결과가 며칠치만 섞여 회의 기대를 읽기 어렵습니다. 그 회의가 처음부터 반영된 이 계약이 회의 뒤 금리를 더 곧게 말합니다.",
      read: "근월물과 함께 보세요. 현재 실효금리보다 높으면 다음 회의(들)에서 인상 쪽, 낮으면 인하 쪽에 무게를 둔 것입니다. ⚠ CME 페드워치가 아니라 같은 원재료로 우리가 계산한 값입니다. ⚠ 달이 바뀌면 다른 계약이라 월말마다 선이 끊깁니다.",
      order: 12.5,
    },
    {
      key: "vvix",
      name: "VVIX (VIX의 변동성)",
      group: "rates",
      source: "YAHOO",
      sourceId: "^VVIX",
      transform: "level",
      layer: "L5",
      type: "level",
      freq: "d",
      unit: "",
      decimals: 1,
      url: "https://finance.yahoo.com/quote/%5EVVIX/",
      sourceLabel: "Yahoo Finance · ^VVIX (원 발표: Cboe)",
      what: "VIX 자체가 앞으로 얼마나 출렁일지에 대한 시장의 예상입니다. 「공포지수의 공포지수」입니다.",
      why: "VIX가 낮아도 VVIX가 높으면, 시장이 **평온해 보이지만 급변에 대비한 보험을 비싸게 사고 있다**는 뜻입니다. 겉의 평온과 속의 긴장을 가릅니다.",
      read: "VIX와 함께 보세요. 둘 다 오르면 이미 흔들리는 것이고, VIX는 낮은데 VVIX만 높으면 **꼬리 위험에 대한 경계**가 커진 것입니다. ⭐ 2007년부터 값이 있습니다.",
      order: 13,
    },
    {
      key: "skew",
      name: "SKEW 지수 (꼬리 위험)",
      group: "rates",
      source: "YAHOO",
      sourceId: "^SKEW",
      transform: "level",
      layer: "L5",
      type: "level",
      freq: "d",
      unit: "",
      decimals: 1,
      url: "https://finance.yahoo.com/quote/%5ESKEW/",
      sourceLabel: "Yahoo Finance · ^SKEW (원 발표: Cboe)",
      what: "S&P500이 크게 한 번에 떨어질 가능성에 시장이 매기는 값입니다. 옵션 가격의 기울기로 계산합니다.",
      why: "VIX가 「평소의 흔들림」이라면 SKEW는 「드물지만 큰 추락」에 대한 보험료입니다. 둘은 따로 움직일 수 있습니다.",
      read: "100이면 꼬리 위험을 따로 매기지 않는 상태, 높을수록 급락 보험이 비쌉니다. ⚠ **SKEW가 높다고 폭락이 온다는 뜻이 아닙니다** — 보험을 사는 사람이 많다는 뜻이고, 과거에 높은 값이 오래 이어진 뒤에도 아무 일이 없었던 적이 많습니다.",
      order: 14,
    },
    {
      /**
       * ⚠ MOVE 대신 쓰는 **지나간** 국채 변동성(2026-09-14, R2b-3). MOVE(ICE)는 라이선스라 받을 수 없고,
       *   Yahoo `^MOVE`는 MOVE가 아니며, 10년물 선물(ZN=F)은 만기 교체일에 가격이 튀어 가짜 변동성이 섞인다.
       *   그래서 이미 받는 DGS10의 **일간 변화**로 계산한다 — 새 출처도, 교체일 함정도 없다.
       * ⭐ 운영 데이터 대조(20일): 2020-03 222 · 2021-06 48 · 2022-10 159 · 2023-03 144 · 2025-04 113 · 2026-09 71(bp) —
       *   MOVE가 높았던 국면과 같은 곳에서 높다. ⚠ 충격 **초기**에는 옵션 가격(MOVE)이 먼저 뛴다(2023-03 SVB).
       */
      key: "ust10y_rvol",
      name: "10년물 국채 금리 실현변동성 (20일, bp)",
      group: "rates",
      source: "DERIVED",
      derived: { op: "realizedVolBp", from: ["ust10y"], carryDays: 5, window: 20 },
      transform: "level",
      layer: "L5",
      type: "level",
      freq: "d",
      unit: "bp",
      decimals: 0,
      url: FRED("DGS10"),
      sourceLabel: "FRED 합성 · DGS10 일간 변화의 20일 표준편차 × √252 (⚠ MOVE 아님)",
      what: "10년 국채 금리가 최근 한 달(20영업일) 동안 **하루에 얼마나 출렁였는지**를 1년 기준 bp로 바꾼 값입니다.",
      why: "금리가 크게 출렁이면 채권을 담보로 돈을 빌리고 위험을 재는 일이 어려워져, 주식·신용까지 긴장이 번집니다. 채권시장의 공포지수로 불리는 **MOVE는 유료 라이선스라** 그 대신 지나간 변동을 직접 잽니다.",
      read: "높을수록 금리시장이 불안합니다. 대략 **100bp를 넘으면 크게 출렁이는 국면**(2020·2022·2023년), 50bp 아래면 조용한 국면이었습니다. ⚠ **MOVE와 같은 값이 아닙니다** — MOVE는 앞으로의 예상이라 충격 초기에 먼저 뛰고, 이 값은 한 박자 늦게 따라옵니다.",
      order: 15,
    },
    {
      /**
       * ⚠ 선물 내재 계산의 「현재 금리」 자리(2026-09-14). 월간 `fed_funds`는 한 달 늦어, FOMC가 금리를 바꾼 직후에는
       *   이미 반영된 인상을 또 인상으로 센다. 일간 값이 그 틈을 막는다. 9/10 기준 두 값은 3.63%로 같다.
       * ⚠ 준칙 모형(`fedhike.ts`)은 2026-11-25부터 목표 범위 상단(`fed_target_upper`)의 중간값을 쓴다 — 확률 계수를 그 정의로 추정했다.
       */
      key: "dff",
      name: "미국 실효 연방기금금리 (일간)",
      group: "rates",
      source: "FRED",
      sourceId: "DFF",
      transform: "level",
      layer: "L0",
      type: "level",
      freq: "d",
      unit: "%",
      decimals: 2,
      url: FRED("DFF"),
      sourceLabel: "FRED · DFF (실효 연방기금금리 일간)",
      what: "은행끼리 하루짜리 돈을 빌릴 때 **어제 실제로 거래된** 금리입니다. 「미국 기준금리」 카드의 월평균과 같은 금리의 **일간** 값입니다.",
      why: "연준이 금리를 바꾸면 **다음 날** 이 값이 움직입니다. 월평균은 한 달이 지나야 따라오므로, 회의 직후의 「지금 금리」는 이 값으로 봐야 합니다.",
      read: "평소에는 월평균과 거의 같습니다. 두 값이 벌어졌다면 **최근에 금리가 바뀐 것**입니다. ⚠ 목표 「범위」 자체가 아니라 그 안에서 거래된 결과입니다.",
      order: 16,
    },
    {
      /**
       * ⭐ 2026-11-24 추가 — 테일러 준칙 확률 모형의 「직전 FOMC 결정」 입력.
       *   과거 FOMC 223회 추정(docs/연구_테일러준칙_계수근거_2026-11-24.md)에서 **직전 결정이 가장 큰 설명력**이었다.
       *   실효금리(dff·fed_funds)는 범위 안에서 출렁여 「결정」을 정확히 못 가린다 — 결정은 목표 범위로 본다.
       * ⚠ 2008-12-16 이후만 있다(그 전은 DFEDTAR 단일 목표). 사이트는 최근 결정만 쓰므로 충분하다.
       */
      key: "fed_target_upper",
      name: "미국 연방기금 목표 범위 상단",
      group: "rates",
      source: "FRED",
      sourceId: "DFEDTARU",
      transform: "level",
      layer: "L0",
      type: "level",
      freq: "d",
      unit: "%",
      decimals: 2,
      url: FRED("DFEDTARU"),
      sourceLabel: "FRED · DFEDTARU (연방기금 목표 범위 상단)",
      what: "FOMC가 **회의에서 정해 발표하는** 연방기금 목표 범위의 위쪽 끝입니다(예: 3.75~4.00%라면 4.00%).",
      why: "실효금리는 그 범위 안에서 시장이 만든 결과이고, 연준이 **무엇을 결정했는지**는 이 값이 바뀐 날로 봅니다. 기사에서 「기준금리」라고 부르는 숫자가 보통 이 범위입니다.",
      read: "값이 바뀐 날이 FOMC가 움직인 날입니다. 올랐으면 인상, 내렸으면 인하, 그대로면 동결입니다. 범위의 폭은 0.25%p라 하단은 이 값에서 0.25를 빼면 됩니다.",
      order: 17,
    },
  ],
};
