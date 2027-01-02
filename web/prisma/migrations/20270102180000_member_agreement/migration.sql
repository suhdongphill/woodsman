-- 회원이 개인정보 수집에 동의한 시각과, 그때의 처리방침 시행일(2027-01-02). 관리자 계정은 NULL.
ALTER TABLE "User" ADD COLUMN "agreedAt" TEXT;
ALTER TABLE "User" ADD COLUMN "agreedPolicy" TEXT;
