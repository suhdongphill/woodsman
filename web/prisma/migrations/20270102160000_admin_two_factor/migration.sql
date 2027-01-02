-- 관리자 메일 2단계 인증 + 비밀번호 변경 시 기존 로그인 해제(2027-01-02).
-- ⚠ twoFactorEmail이 NULL이면 꺼진 것이다. 이 마이그레이션만으로는 로그인 방식이 바뀌지 않는다 —
--    관리자 화면에서 코드를 실제로 받아 확인해야 켜진다(메일이 고장 난 채 켜져 잠기는 일을 막는다).
ALTER TABLE "User" ADD COLUMN "twoFactorEmail" TEXT;
-- 비밀번호를 바꾸거나 2단계 인증을 켜면 1 오른다. 토큰에 담긴 값과 다르면 그 로그인은 무효다.
ALTER TABLE "User" ADD COLUMN "sessionEpoch" INTEGER NOT NULL DEFAULT 0;

-- 메일로 보낸 1회용 코드. ⚠ 코드 원문은 저장하지 않는다(AUTH_SECRET으로 만든 HMAC만).
CREATE TABLE "AuthChallenge" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL
);
CREATE UNIQUE INDEX "AuthChallenge_userId_purpose_key" ON "AuthChallenge"("userId", "purpose");
