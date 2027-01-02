/**
 * 메일 코드 발급·확인. 규칙은 `lib/two-factor.ts`, 여기는 저장과 발송만 잇는다.
 */
import { execute, queryOne } from "@/lib/d1";
import { sendMail } from "@/lib/mail";
import { canReuse, CODE_TTL_MS, generateCode, hashCode, MAX_CODE_ATTEMPTS, normalizeCode } from "@/lib/two-factor";

export type ChallengePurpose = "login" | "enable";

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET이 없어 인증 코드를 만들 수 없습니다.");
  return value;
}

/** 코드를 메일로 보내고 챌린지 id를 돌려준다. 보내지 못하면 던진다(기록도 지운다). */
export async function issueChallenge(input: {
  userId: string;
  purpose: ChallengePurpose;
  target: string;
}): Promise<string> {
  const now = new Date();
  const existing = await queryOne<{
    id: string;
    createdAt: string;
    expiresAt: string;
    attempts: number;
    target: string;
  }>(`SELECT id, createdAt, expiresAt, attempts, target FROM AuthChallenge WHERE userId = ? AND purpose = ?`, [
    input.userId,
    input.purpose,
  ]);
  if (existing && canReuse(existing, input.target, now)) return existing.id;

  const id = crypto.randomUUID();
  const code = generateCode();
  await execute(
    `INSERT INTO AuthChallenge (id, userId, purpose, target, codeHash, attempts, expiresAt, createdAt)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)
     ON CONFLICT(userId, purpose) DO UPDATE SET id = excluded.id, target = excluded.target,
       codeHash = excluded.codeHash, attempts = 0, expiresAt = excluded.expiresAt, createdAt = excluded.createdAt`,
    [
      id,
      input.userId,
      input.purpose,
      input.target,
      await hashCode(secret(), id, code),
      new Date(now.getTime() + CODE_TTL_MS).toISOString(),
      now.toISOString(),
    ],
  );

  try {
    await sendMail({
      to: input.target,
      subject: input.purpose === "login" ? "Woodsman 관리자 로그인 코드" : "Woodsman 2단계 인증 확인 코드",
      text:
        `인증 코드: ${code}\n\n10분 안에 입력하세요. 한 번만 쓸 수 있습니다.\n\n` +
        (input.purpose === "login"
          ? "직접 로그인한 것이 아니라면 누군가 비밀번호를 알고 있다는 뜻입니다. 바로 비밀번호를 바꾸세요.\n"
          : "직접 요청한 것이 아니라면 이 메일을 무시하세요.\n"),
    });
  } catch (error) {
    await execute(`DELETE FROM AuthChallenge WHERE id = ?`, [id]);
    throw error;
  }
  return id;
}

export async function findChallengeUserId(id: string, purpose: ChallengePurpose): Promise<string | null> {
  const row = await queryOne<{ userId: string }>(`SELECT userId FROM AuthChallenge WHERE id = ? AND purpose = ?`, [
    id,
    purpose,
  ]);
  return row?.userId ?? null;
}

/**
 * 코드가 맞으면 챌린지를 지우고 받은 주소를 돌려준다. 아니면 null.
 * ⚠ 횟수를 **먼저 올리고** 대조한다. 동시에 여러 개를 던져도 코드 하나에 5번을 넘지 못한다.
 */
export async function consumeChallenge(input: {
  id: string;
  userId: string;
  purpose: ChallengePurpose;
  code: string;
}): Promise<string | null> {
  const code = normalizeCode(input.code);
  if (!code) return null;
  const row = await queryOne<{ codeHash: string; target: string }>(
    `UPDATE AuthChallenge SET attempts = attempts + 1
      WHERE id = ? AND userId = ? AND purpose = ? AND attempts < ? AND expiresAt > ?
      RETURNING codeHash, target`,
    [input.id, input.userId, input.purpose, MAX_CODE_ATTEMPTS, new Date().toISOString()],
  );
  if (!row || row.codeHash !== (await hashCode(secret(), input.id, code))) return null;
  const used = await queryOne<{ id: string }>(`DELETE FROM AuthChallenge WHERE id = ? RETURNING id`, [input.id]);
  return used ? row.target : null;
}
