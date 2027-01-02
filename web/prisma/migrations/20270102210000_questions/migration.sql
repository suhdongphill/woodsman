-- 회원 질문(2027-01-02). 질문은 Post(type='QUESTION')에 담는다 — 댓글·신고·승인을 그대로 쓰기 위해서다.
-- ⚠ 글 목록(features/posts/repository)은 질문을 모두 뺀다.
ALTER TABLE "Post" ADD COLUMN "authorUserId" TEXT REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Post" ADD COLUMN "authorName" TEXT;
ALTER TABLE "Post" ADD COLUMN "answer" TEXT;
ALTER TABLE "Post" ADD COLUMN "answeredAt" DATETIME;
CREATE INDEX "Post_authorUserId_idx" ON "Post"("authorUserId");
