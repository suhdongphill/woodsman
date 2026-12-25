-- AI 사용량이 「어느 달의 것인가」(2026-12-25). 전에는 달을 적지 않아 「이번 달 사용량」이 영영 누적됐다 —
-- 9월부터의 합계가 100만을 넘으면서 유료 AI가 잠겼고, 달이 바뀌어도 풀리지 않았을 것이다.
-- ⚠ 지금까지의 누적은 2026-12의 것으로 본다. 0으로 지우지 않는다 — 이번 달 실제 사용량보다 적게 세는 쪽이 위험하다.
ALTER TABLE "AiProvider" ADD COLUMN "usageMonth" TEXT;
ALTER TABLE "AiConfig" ADD COLUMN "usageMonth" TEXT;
UPDATE "AiProvider" SET "usageMonth" = '2026-12';
UPDATE "AiConfig" SET "usageMonth" = '2026-12';
