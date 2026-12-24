-- 배당주 인컴 설계(2026-12-24) — 볼트 배치 `_scripts/export-portal-income.py`가 굽고 `refresh-income.ps1`이 싣는다. 추가만 한다.
-- ⚠ 사이트는 점수를 저장하지 않는다. 입력값(IncomeCandidate.data = Company JSON)만 싣고 점수·판정은 읽을 때 lib/income-design이 계산한다
--   (계산식이 한 곳 — 엑셀 대조는 scripts/income-design/verify.ts).
-- ⚠ 볼트는 IncomeRun을 **맨 마지막에** 넣는다. 화면은 IncomeRun에 있는 실행만 읽으므로 적재 중인 실행은 보이지 않는다.
-- 계좌 정보 없음(보유 여부는 화면이 ModelHolding과 종목코드로 맞춘다).
CREATE TABLE "IncomeRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelAsOf" TEXT NOT NULL,
    "sourceSha256" TEXT NOT NULL,
    "collectedAt" TEXT NOT NULL,
    "weights" TEXT NOT NULL,
    "params" TEXT NOT NULL,
    "meta" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "IncomeRun_collectedAt_idx" ON "IncomeRun"("collectedAt");

CREATE TABLE "IncomeCandidate" (
    "runId" TEXT NOT NULL,
    "stockCode" TEXT NOT NULL,
    "ord" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "sector" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    PRIMARY KEY ("runId", "stockCode")
);
CREATE INDEX "IncomeCandidate_stockCode_idx" ON "IncomeCandidate"("stockCode");

-- 관리자 관심 표시 — 점수를 보고 고른 기업(공개하지 않는다). 실행이 바뀌어도 남도록 종목코드에 붙인다.
CREATE TABLE "IncomePick" (
    "stockCode" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "pickedAt" TEXT NOT NULL,
    "pickedBy" TEXT NOT NULL,
    "note" TEXT
);
