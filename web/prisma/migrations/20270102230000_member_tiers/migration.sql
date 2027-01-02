-- 회원 등급 2단계와 화면별 공개 범위(2027-01-02). 처음 값은 「누구나」라 배포만으로 잠기는 것은 없다.
ALTER TABLE "User" ADD COLUMN "tier" TEXT NOT NULL DEFAULT 'BASIC';
ALTER TABLE "SiteConfig" ADD COLUMN "accessPortfolio" TEXT NOT NULL DEFAULT 'PUBLIC';
ALTER TABLE "SiteConfig" ADD COLUMN "accessJournal" TEXT NOT NULL DEFAULT 'PUBLIC';
ALTER TABLE "SiteConfig" ADD COLUMN "accessLeaders" TEXT NOT NULL DEFAULT 'PUBLIC';
