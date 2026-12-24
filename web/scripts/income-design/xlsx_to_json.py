"""
배당주 인컴 설계 — 엑셀 모델을 웹 JSON으로 바꾼다(1번 조각 · 2026-12-24).

쓰는 법 (저장소 루트에서):
    python web/scripts/income-design/xlsx_to_json.py docs/holdings-dividend-selection-model.xlsx

⚠ 출력(web/data/income-design/model.json)과 원본 엑셀은 **커밋하지 않는다**(.gitignore).
   저장소가 공개라서, 관리자 전용 화면의 데이터가 GitHub에서 그대로 보이게 된다(/briefing/과 같은 이유).

⚠ 무엇을 옮기나:
   - **입력값만** 웹 계산의 재료로 옮긴다(가중치·감점·판정 기준·포트폴리오 규칙·기업별 원자료·0~100점·리스크 입력).
   - 엑셀이 계산한 값(가중점수·감점·최종점수·순위·판정·포트폴리오 가중평균·YOC)은 `excel` 칸에 **따로** 담는다.
     웹 계산이 이 값과 같은지 `verify-income-design.ts`가 대조한다 — 같은 숫자를 두 번 믿지 않는다.
   - 빈칸은 null로 둔다. **0으로 바꾸지 않는다**(미확인 ≠ 0).

⚠ 엑셀 수식값(data_only)은 엑셀이 마지막으로 저장할 때 계산한 캐시다. 다른 도구로 저장한 파일이면 비어 있을 수 있어
   그 경우 멈춘다(조용히 빈 기대값으로 대조를 통과시키지 않는다).
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import sys
from pathlib import Path

import openpyxl

REQUIRED_SHEETS = [
    "README_사용법", "모델_가중치", "후보군_데이터", "리스크_수급", "점수_순위",
    "섹터별_요약", "포트폴리오_예시", "배당성장_시나리오", "출처_메모",
]

CANDIDATE_COLS = {
    "기업명": "name", "섹터": "sector", "핵심 자회사/사업": "coreBusiness", "시가총액(억원)": "marketCapEok",
    "2027E 성장률": "growth2027", "예상 DPS(원)": "dps", "예상 배당수익률": "dividendYield",
    "총주주환원수익률": "totalShareholderYield", "PBR(배)": "pbr", "NAV 할인율": "navDiscount", "ROE": "roe",
    "재무안정성 지표": "stabilityNote", "밸류업 핵심": "valueUpNote", "위험/주의": "riskNote",
    "출처 URL": "sourceUrl", "기준일/추정 여부": "asOfNote",
}

# 리스크_수급 — 입력 열만(자동 열은 excel 칸으로)
RISK_INPUT_COLS = {
    "외국인 5일 순매수(억원)": "foreign5d", "외국인 20일 순매수(억원)": "foreign20d",
    "기관 5일 순매수(억원)": "inst5d", "기관 20일 순매수(억원)": "inst20d",
    "외국인 지분율": "foreignOwnership", "외국인 지분율 20일 변화": "foreignOwnershipChg20d",
    "자사주 발표 유형": "buybackType", "신규 매입금액(억원)": "newBuybackEok",
    "신규매입/소각 발행주식 대비": "buybackShareRatio", "매입 시작일": "buybackStart", "매입 종료일": "buybackEnd",
    "실제 취득 진행률": "buybackProgress", "소각 확정 여부": "cancelStatus",
    "남은 주주환원 약속(억원)": "remainingPromiseEok", "최대주주·임원 매도": "insiderSale",
    "매도 규모·사유": "insiderSaleNote", "최근 실적 서프라이즈/쇼크": "earningsSurprise", "실적 메모": "earningsNote",
    "다음 분기 적자 전망": "nextQuarterLoss", "2027 실적 전망 방향": "outlook2027", "핵심 자회사": "keySubsidiary",
    "핵심 자회사 이익 의존도": "subsidiaryDependence", "상장 자회사 NAV 민감도": "navSensitivity",
    "지분가치 하락 NAV 직격": "navDirectHit", "일회성 이익 의존": "oneOffProfit",
    "환율·원자재·금리·소비 민감도": "macroSensitivity", "배당 축소 확인": "dividendCut",
    "수급·모멘텀 점수(0~100)": "flowScore", "데이터 기준일": "riskAsOf", "출처 URL": "riskSourceUrl",
    "데이터 신뢰도": "reliability",
}
RISK_AUTO_COLS = {
    "수급 판정(자동)": "flowVerdict", "레드플래그 감점(자동)": "penalty", "레드플래그 사유(자동)": "penaltyReasons",
}

SCORE_INPUT_COLS = {
    "배당·지속성": "dividend", "재무안정성": "stability", "2027 성장성": "growth", "저평가": "valuation",
    "밸류업 실행력": "valueUp", "유동성·지배구조": "liquidityGovernance",
}
SCORE_AUTO_COLS = {
    "가중점수": "weighted", "레드플래그 감점": "penalty", "최종점수": "final", "전체 순위": "rank",
    "섹터 내 순위": "sectorRank", "판정": "verdict", "현금배당 5%": "hurdle", "데이터 신뢰도": "reliability",
    "레드플래그 사유": "penaltyReasons",
}

WEIGHT_KEYS = {
    "배당수익률·지속성": "dividend", "재무안정성": "stability", "2027 성장성": "growth", "저평가": "valuation",
    "밸류업 실행력": "valueUp", "포트폴리오·유동성·지배구조": "liquidityGovernance", "수급·실적 모멘텀·오버행": "flow",
}
PARAM_ROWS = {  # 모델_가중치 A열 → 키 (입력값)
    "현금배당 허들": "cashYieldHurdle", "최소 시가총액 (억원)": "minMarketCapEok",
    "최소 일평균 거래대금 (억원)": "minDailyValueEok", "비금융 부채비율 상한": "maxDebtRatio",
    "금융 CET1 하한": "minCet1", "금융 NPL 상한": "maxNpl",
    "감점 상한 (최대 차감)": "penaltyCap",
    "외국인·기관 동반 순매도 지속": "pJointSelling", "외국인 순매도·기관 흡수": "pForeignSellInstAbsorb",
    "최대주주·임원 매도 (일반)": "pInsiderSale", "최대주주 매도 (사유 명확·지분 유지)": "pInsiderSaleClear",
    "다음 분기 영업적자 전망": "pNextQuarterLoss", "실적 전망 하향": "pOutlookDown",
    "핵심 자회사 이익 의존도 70% 이상": "pDependence70", "핵심 자회사 이익 의존도 50~70%": "pDependence50",
    "상장 자회사 지분가치 하락이 NAV 직격": "pNavDirectHit", "일회성 이익 의존": "pOneOff",
    "보유분 소각 중심·신규매입 시총 1% 미만": "pCancelOnlySmallBuy", "배당 축소 확인": "pDividendCut",
    "핵심 후보 기준 (최종점수)": "coreMin", "통과 기준": "passMin", "주의 기준": "cautionMin",
    "재무안정성 제외 기준": "stabilityExclude", "유동성·지배구조 제외 기준": "liquidityExclude",
    "금융지주 최소 비중 (%)": "finMin", "금융지주 최대 비중 (%)": "finMax", "단일 종목 최대 비중 (%)": "singleMax",
    "대형 일반지주 최소 비중 (%)": "largeMin", "대형 일반지주 최대 비중 (%)": "largeMax",
    "소비재·식품·유통 최소 비중 (%)": "consumerMin", "소비재·식품·유통 권장 상단 (%)": "consumerMax",
    "산업재·소재 위성 최소 비중 (%)": "industrialMin", "산업재·소재 위성 최대 비중 (%)": "industrialMax",
    "최소 종목 수 (개)": "minCount", "최대 종목 수 (개)": "maxCount",
    "리밸런싱 재검토: 단일 종목 (%)": "rebalanceSingle", "리밸런싱 재검토: 금융지주 합산 (%)": "rebalanceFin",
    "총수익률 목표 (연, %)": "totalReturnTarget", "가중 레드플래그 감점 주의 기준 (점)": "weightedPenaltyWarn",
}

PORTFOLIO_BLOCKS = [  # (제목 행, 헤더 행, 첫 종목 행, 합계 행, 키)
    (12, 14, 15, 23, "core-satellite"),
    (29, 31, 32, 41, "cash-5"),
    (48, 50, 51, 59, "total-return"),
]


class ModelError(Exception):
    pass


def clean(v):
    """빈칸·빈 문자열은 null. 날짜는 ISO 문자열."""
    if v is None:
        return None
    if isinstance(v, str):
        s = v.strip()
        return s or None
    if isinstance(v, (dt.datetime, dt.date)):
        return v.date().isoformat() if isinstance(v, dt.datetime) else v.isoformat()
    return v


def header_map(ws, row: int) -> dict[str, int]:
    return {str(c.value).strip(): c.column for c in ws[row] if c.value is not None}


def need_cols(sheet: str, hdr: dict[str, int], cols, errors: list[str]):
    for col in cols:
        if col not in hdr:
            errors.append(f"「{sheet}」 시트에 「{col}」 열이 없습니다.")


def read_rows(ws, hdr_row: int, mapping: dict[str, str]) -> list[dict]:
    hdr = header_map(ws, hdr_row)
    out = []
    for r in range(hdr_row + 1, ws.max_row + 1):
        name = clean(ws.cell(r, hdr["기업명"]).value)
        if not name:
            continue
        out.append({key: clean(ws.cell(r, hdr[col]).value) for col, key in mapping.items()} | {"name": name})
    return out


def convert(path: Path) -> dict:
    raw = path.read_bytes()
    wb_f = openpyxl.load_workbook(path)  # 수식 그대로
    wb_v = openpyxl.load_workbook(path, data_only=True)  # 엑셀이 저장한 계산값

    errors: list[str] = []
    for s in REQUIRED_SHEETS:
        if s not in wb_f.sheetnames:
            errors.append(f"필수 시트 「{s}」가 없습니다.")
    if errors:
        raise ModelError("\n".join(errors))

    # 열 구조 검증 — 무엇이 빠졌는지 전부 모아서 한 번에 알린다
    need_cols("후보군_데이터", header_map(wb_v["후보군_데이터"], 3), CANDIDATE_COLS, errors)
    need_cols("리스크_수급", header_map(wb_v["리스크_수급"], 3), ["기업명", *RISK_INPUT_COLS, *RISK_AUTO_COLS], errors)
    need_cols("점수_순위", header_map(wb_v["점수_순위"], 3), ["기업명", *SCORE_INPUT_COLS, *SCORE_AUTO_COLS], errors)
    if errors:
        raise ModelError("\n".join(errors))

    # 가중치·파라미터
    ws = wb_v["모델_가중치"]
    weights, params = {}, {}
    for r in range(1, ws.max_row + 1):
        label = clean(ws.cell(r, 1).value)
        val = ws.cell(r, 2).value
        if label in WEIGHT_KEYS:
            weights[WEIGHT_KEYS[label]] = val
        elif label in PARAM_ROWS:
            params[PARAM_ROWS[label]] = val
    for label, key in WEIGHT_KEYS.items():
        if not isinstance(weights.get(key), (int, float)):
            errors.append(f"「모델_가중치」 「{label}」 가중치가 숫자가 아닙니다.")
    for label, key in PARAM_ROWS.items():
        if not isinstance(params.get(key), (int, float)):
            errors.append(f"「모델_가중치」 「{label}」 값이 숫자가 아닙니다.")
    if errors:
        raise ModelError("\n".join(errors))

    candidates = read_rows(wb_v["후보군_데이터"], 3, CANDIDATE_COLS)
    risk_in = {r["name"]: r for r in read_rows(wb_v["리스크_수급"], 3, RISK_INPUT_COLS)}
    risk_auto = {r["name"]: r for r in read_rows(wb_v["리스크_수급"], 3, RISK_AUTO_COLS)}
    score_in = {r["name"]: r for r in read_rows(wb_v["점수_순위"], 3, SCORE_INPUT_COLS)}
    score_auto = {r["name"]: r for r in read_rows(wb_v["점수_순위"], 3, SCORE_AUTO_COLS)}

    names = [c["name"] for c in candidates]
    dup = sorted({n for n in names if names.count(n) > 1})
    if dup:
        errors.append(f"「후보군_데이터」 기업명이 중복됩니다: {', '.join(dup)}")
    for sheet, rows in (("리스크_수급", risk_in), ("점수_순위", score_in)):
        missing = [n for n in names if n not in rows]
        extra = [n for n in rows if n not in names]
        if missing:
            errors.append(f"「{sheet}」에 없는 기업: {', '.join(missing)}")
        if extra:
            errors.append(f"「{sheet}」에만 있는 기업: {', '.join(extra)}")
    if errors:
        raise ModelError("\n".join(errors))

    companies, excel_companies = [], {}
    for c in candidates:
        n = c["name"]
        ri = {k: v for k, v in risk_in[n].items() if k != "name"}
        si = {k: v for k, v in score_in[n].items() if k != "name"}
        for k, v in si.items():
            if not isinstance(v, (int, float)):
                errors.append(f"「점수_순위」 {n} 「{k}」 점수가 비어 있거나 숫자가 아닙니다.")
        companies.append({
            **c,
            "stockCode": None,  # ⚠ 향후 종목코드 — 지금은 기업명이 식별자
            "scores": si,
            "risk": ri,
        })
        sa = score_auto[n]
        if sa.get("final") is None:
            errors.append(f"「점수_순위」 {n} 최종점수 계산값이 없습니다 — 엑셀에서 열어 저장한 파일인지 확인하세요.")
        excel_companies[n] = {
            **{k: v for k, v in sa.items() if k != "name"},
            "flowVerdict": risk_auto[n]["flowVerdict"],
            "riskPenalty": risk_auto[n]["penalty"],
            "riskPenaltyReasons": risk_auto[n]["penaltyReasons"],
        }
    if errors:
        raise ModelError("\n".join(errors))

    # 포트폴리오
    ws_f, ws_v = wb_f["포트폴리오_예시"], wb_v["포트폴리오_예시"]
    portfolios, excel_portfolios = [], {}
    for title_row, hdr_row, first, total_row, key in PORTFOLIO_BLOCKS:
        hdr = header_map(ws_f, hdr_row)
        for col in ("종목명 (입력)", "비중(%)", "역할"):
            if col not in hdr:
                errors.append(f"「포트폴리오_예시」 {title_row}행 블록에 「{col}」 열이 없습니다.")
        if errors:
            raise ModelError("\n".join(errors))
        holdings = []
        for r in range(first, total_row):
            nm = clean(ws_f.cell(r, hdr["종목명 (입력)"]).value)
            if not nm:
                continue
            if nm not in names:
                errors.append(f"「포트폴리오_예시」 {r}행 종목 「{nm}」가 후보군_데이터에 없습니다.")
            holdings.append({"name": nm, "weightPct": ws_f.cell(r, hdr["비중(%)"]).value,
                             "role": clean(ws_f.cell(r, hdr["역할"]).value)})
        title = clean(ws_f.cell(title_row, 1).value)
        portfolios.append({
            "key": key, "title": title,
            "summary": clean(ws_f.cell(title_row + 1, 1).value),
            "strengths": clean(ws_f.cell(total_row + 3, 1).value),
            "weaknesses": clean(ws_f.cell(total_row + 4, 1).value),
            "holdings": holdings,
        })
        tv = [ws_v.cell(total_row, c).value for c in range(2, 7)]
        excel_portfolios[key] = {"weightSum": tv[0], "cashYield": tv[1], "tsrConfirmed": tv[2],
                                 "finalScore": tv[3], "penalty": tv[4]}
    exclusion = clean(ws_f.cell(46, 1).value)
    if errors:
        raise ModelError("\n".join(errors))

    # 배당성장 시나리오 기본 두 줄(입력) + 엑셀 계산값
    ws_g = wb_v["배당성장_시나리오"]
    scenarios, excel_scen = [], {}
    for r in (5, 6):
        row = [ws_g.cell(r, c).value for c in range(1, 11)]
        scenarios.append({"label": clean(row[0]), "initialYield": row[1], "dpsGrowth": row[2],
                          "buybackEffect": row[3], "valuationChange": row[4]})
        excel_scen[clean(row[0])] = {"totalReturn": row[5], "yoc5": row[6], "yoc10": row[7], "yoc12": row[8],
                                     "cumulative10Per100": row[9]}

    # 출처 메모
    ws_s = wb_v["출처_메모"]
    sources, notes = [], []
    for r in range(4, ws_s.max_row + 1):
        a, b, c, d = (clean(ws_s.cell(r, i).value) for i in range(1, 5))
        if a and b:
            sources.append({"title": a, "url": b, "asOf": c, "usedFor": d})
        elif a:
            notes.append(a)

    return {
        "meta": {
            "modelAsOf": "2026-12-24",
            "sourceFile": path.name,
            "sha256": hashlib.sha256(raw).hexdigest(),
            "convertedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            "companyCount": len(companies),
        },
        "weights": weights,
        "params": params,
        "companies": companies,
        "portfolios": portfolios,
        "portfolioExclusionNote": exclusion,
        "growthScenarios": scenarios,
        "sources": sources,
        "sourceNotes": notes,
        "excel": {"companies": excel_companies, "portfolios": excel_portfolios, "growthScenarios": excel_scen},
    }


def main() -> int:
    if len(sys.argv) < 2:
        print("쓰는 법: python xlsx_to_json.py <엑셀 경로> [출력 경로]", file=sys.stderr)
        return 2
    src = Path(sys.argv[1])
    if src.suffix.lower() != ".xlsx":
        print(f"⚠ .xlsx 파일만 받습니다: {src.name}", file=sys.stderr)
        return 2
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parents[2] / "data" / "income-design" / "model.json"
    try:
        model = convert(src)
    except ModelError as e:
        print("⚠ 엑셀 구조가 맞지 않아 JSON을 쓰지 않았습니다(기존 파일은 그대로):", file=sys.stderr)
        print(str(e), file=sys.stderr)
        return 1
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(model, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(out)  # ⚠ 다 쓴 뒤에 바꾼다 — 실패한 변환이 기존 JSON을 반쯤 덮지 않게
    m = model["meta"]
    print(f"기업 {m['companyCount']}개 · sha256 {m['sha256'][:12]} → {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
