/** 회원(구글 가입)의 DB 접근. */
import { execute, getD1, queryOne } from "@/lib/d1";

export type LinkedUser = { id: string; email: string; name: string | null; role: string; sessionEpoch: number };

export async function findLinkedUser(provider: string, providerAccountId: string): Promise<LinkedUser | null> {
  return queryOne<LinkedUser>(
    `SELECT u.id, u.email, u.name, u.role, u.sessionEpoch FROM Account a JOIN User u ON u.id = a.userId
      WHERE a.provider = ? AND a.providerAccountId = ?`,
    [provider, providerAccountId],
  );
}

/**
 * 회원과 구글 연결을 한 번에 만든다(하나만 남지 않게 batch).
 * ⚠ role은 인자로 받지 않는다 — 항상 USER다. 구글 토큰·이름·사진은 저장하지 않는다.
 */
export async function createMember(input: {
  provider: string;
  providerAccountId: string;
  email: string;
  nickname: string;
  agreedPolicy: string;
}): Promise<void> {
  const db = await getD1();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO User (id, email, emailVerified, name, role, agreedAt, agreedPolicy, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, 'USER', ?, ?, ?, ?)`,
      )
      .bind(id, input.email, now, input.nickname, now, input.agreedPolicy, now, now),
    db
      .prepare(`INSERT INTO Account (id, userId, type, provider, providerAccountId) VALUES (?, ?, 'oidc', ?, ?)`)
      .bind(crypto.randomUUID(), id, input.provider, input.providerAccountId),
  ]);
}

export async function updateNickname(userId: string, nickname: string): Promise<void> {
  await execute(`UPDATE User SET name = ?, updatedAt = ? WHERE id = ?`, [nickname, new Date().toISOString(), userId]);
}

export async function findMemberSince(userId: string): Promise<string | null> {
  const row = await queryOne<{ createdAt: string }>(`SELECT createdAt FROM User WHERE id = ?`, [userId]);
  return row?.createdAt ?? null;
}
