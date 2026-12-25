-- 계열마다 「마지막으로 받은 시각」(MAX(updatedAt))을 30만 행을 훑지 않고 찾는다(2026-12-25).
-- 이 조회가 하루 366번 · 합 43초로 D1 시간의 두 번째 몫이었다(첫째는 41380ba에서 고침).
CREATE INDEX "MacroPoint_seriesKey_updatedAt_idx" ON "MacroPoint"("seriesKey", "updatedAt");
