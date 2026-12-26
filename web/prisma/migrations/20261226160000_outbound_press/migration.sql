-- 「실제로 누른 클릭」을 따로 센다(2026-12-26). 옛 count는 /go/ 주소를 연 요청 수라 자동 방문이 섞여 있다.
-- 옛 숫자는 고치지도 지우지도 않는다.
ALTER TABLE "OutboundClick" ADD COLUMN "pressCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OutboundSource" ADD COLUMN "pressCount" INTEGER NOT NULL DEFAULT 0;
