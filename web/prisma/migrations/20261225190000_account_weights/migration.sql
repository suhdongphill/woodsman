-- 계좌별 종목 비율(2026-12-25 · 인컴 S5) — 볼트 export-portal-portfolio.py가 계산한 **비율만** 둔다. 금액·수량·계좌번호 칸이 없다.
-- ModelHolding은 같은 종목을 증권사끼리 합친 한 행이라 계좌를 나눌 수 없어 따로 둔다.
-- 한 계좌·한 기준 시각 = 한 행(holdings는 JSON) — 반쯤 실린 상태가 생기지 않는다.
CREATE TABLE "AccountWeights" (
    "accountType" TEXT NOT NULL,
    "asOf" TEXT NOT NULL,
    "cashPct" REAL NOT NULL,
    "holdings" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    PRIMARY KEY ("accountType", "asOf")
);
