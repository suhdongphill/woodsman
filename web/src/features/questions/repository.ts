/**
 * 회원 질문의 DB 접근 — Post 표의 type='QUESTION'만 다룬다.
 * ⚠ 본문은 **글자 그대로** 저장하고 글자로 그린다(HTML로 바꾸지 않는다). 회원이 쓴 글이다.
 */
import { execute, queryAll, queryOne, toBool } from "@/lib/d1";

export type Question = {
  id: string;
  title: string;
  body: string;
  authorUserId?: string;
  authorName: string;
  published: boolean;
  answer?: string;
  answeredAt?: string;
  createdAt: string;
  commentCount: number;
};

type Row = {
  id: string;
  title: string;
  body: string | null;
  authorUserId: string | null;
  authorName: string | null;
  published: number;
  answer: string | null;
  answeredAt: string | null;
  createdAt: string;
  commentCount: number;
};

const SELECT = `SELECT p.id, p.title, p.body, p.authorUserId, p.authorName, p.published, p.answer, p.answeredAt, p.createdAt,
       (SELECT COUNT(*) FROM Comment c WHERE c.postId = p.id AND c.status = 'VISIBLE') AS commentCount
  FROM Post p WHERE p.type = 'QUESTION'`;

const toQuestion = (r: Row): Question => ({
  id: r.id,
  title: r.title,
  body: r.body ?? "",
  authorUserId: r.authorUserId ?? undefined,
  authorName: r.authorName ?? "회원",
  published: toBool(r.published),
  answer: r.answer ?? undefined,
  answeredAt: r.answeredAt ?? undefined,
  createdAt: r.createdAt,
  commentCount: r.commentCount,
});

export async function loadPublicQuestions(limit = 100): Promise<Question[]> {
  return (await queryAll<Row>(`${SELECT} AND p.published = 1 ORDER BY p.createdAt DESC LIMIT ?`, [limit])).map(toQuestion);
}

/** 승인을 기다리는 내 질문 — 올린 뒤 사라진 것처럼 보이지 않게 목록 위에 보인다. */
export async function loadMyPendingQuestions(userId: string): Promise<Question[]> {
  return (
    await queryAll<Row>(`${SELECT} AND p.published = 0 AND p.authorUserId = ? ORDER BY p.createdAt DESC LIMIT 20`, [userId])
  ).map(toQuestion);
}

/** 관리자 목록 — 승인 대기 먼저, 그다음 답변 없는 것. */
export async function loadQuestionsForAdmin(limit = 200): Promise<Question[]> {
  return (
    await queryAll<Row>(`${SELECT} ORDER BY p.published ASC, (p.answer IS NOT NULL) ASC, p.createdAt DESC LIMIT ?`, [limit])
  ).map(toQuestion);
}

export async function findQuestion(id: string): Promise<Question | null> {
  const row = await queryOne<Row>(`${SELECT} AND p.id = ?`, [id]);
  return row ? toQuestion(row) : null;
}

export async function countQuestionsSince(userId: string, since: string): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*) AS n FROM Post WHERE type = 'QUESTION' AND authorUserId = ? AND createdAt >= ?`,
    [userId, since],
  );
  return row?.n ?? 0;
}

/** 관리자가 손봐야 하는 것 — 승인 대기이거나 답변이 없는 질문. */
export async function countQuestionsToHandle(): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*) AS n FROM Post WHERE type = 'QUESTION' AND (published = 0 OR answer IS NULL)`,
  );
  return row?.n ?? 0;
}

export async function createQuestion(input: {
  title: string;
  body: string;
  userId: string;
  authorName: string;
}): Promise<string> {
  const now = new Date();
  // 숫자 id — 조회 집계(lib/beacon-path)가 /board/<숫자>만 센다.
  const id = String(now.getTime());
  const iso = now.toISOString();
  await execute(
    `INSERT INTO Post (id, slug, type, section, title, body, source, commentsEnabled, published, authorUserId, authorName, createdAt, updatedAt)
     VALUES (?, ?, 'QUESTION', 'COMMUNITY', ?, ?, 'SELF', 1, 0, ?, ?, ?, ?)`,
    [id, `q-${id}`, input.title, input.body, input.userId, input.authorName, iso, iso],
  );
  return id;
}

export async function setQuestionPublished(id: string, published: boolean): Promise<void> {
  const now = new Date().toISOString();
  await execute(
    `UPDATE Post SET published = ?, publishedAt = CASE WHEN ? = 1 THEN COALESCE(publishedAt, ?) ELSE publishedAt END, updatedAt = ?
      WHERE id = ? AND type = 'QUESTION'`,
    [published ? 1 : 0, published ? 1 : 0, now, now, id],
  );
}

/** 답변을 쓰면 공개까지 한다 — 답했는데 승인을 잊어 안 보이는 일을 막는다. */
export async function saveAnswer(id: string, answer: string): Promise<void> {
  const now = new Date().toISOString();
  await execute(`UPDATE Post SET answer = ?, answeredAt = COALESCE(answeredAt, ?) WHERE id = ? AND type = 'QUESTION'`, [
    answer,
    now,
    id,
  ]);
  await setQuestionPublished(id, true);
}

export async function deleteQuestion(id: string): Promise<void> {
  await execute(`DELETE FROM Post WHERE id = ? AND type = 'QUESTION'`, [id]);
}
