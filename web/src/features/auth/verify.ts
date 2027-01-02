/**
 * 비밀번호 대조와 시도 제한. 로그인과 관리자 보안 화면이 같은 길을 쓴다.
 */
import { compare } from "bcryptjs";
import { checkAttempt, maskEmail, recordFailure } from "@/lib/login-throttle";
import { findLoginAttempt, findUserByEmail, saveLoginAttempt, type AuthUserRow } from "./repository";

/**
 * 잠겨 있으면 true.
 * ⚠ 화면에는 사유를 구분해 알려주지 않는다(CLAUDE.md §6). "잠겼습니다"는 그 자체가
 *    "이 주소를 두드릴 값어치가 있다"는 신호다. 대신 서버 로그에는 반드시 남긴다(§3).
 */
export async function isLocked(email: string): Promise<boolean> {
  const verdict = checkAttempt(await findLoginAttempt(email), new Date());
  if (verdict.kind !== "locked") return false;
  console.error("[auth] 로그인 시도 제한으로 거절했다", {
    email: maskEmail(email),
    failures: verdict.failures,
    retryAfterSeconds: verdict.retryAfterSeconds,
  });
  return true;
}

/** 비밀번호든 메일 코드든 틀리면 같은 계정의 실패로 센다. */
export async function countFailure(email: string): Promise<void> {
  const next = recordFailure(await findLoginAttempt(email), new Date());
  await saveLoginAttempt(email, next);
  /** ⚠ 계정 없음과 비밀번호 틀림을 **로그에서도** 구분하지 않는다. */
  console.error("[auth] 로그인 실패", { email: maskEmail(email), failures: next.failures });
}

/**
 * 맞으면 사용자, 아니면 null. 실패 기록은 지우지 않는다 — 2단계까지 끝난 뒤 부른 쪽이 지운다.
 *
 * ⚠ **대조하기 전에** 잠금을 본다. bcrypt가 이 워커에서 가장 비싼 연산이라, 잠긴 계정에도 돌리면
 *    잠금이 방어가 아니라 공격자가 CPU를 태우는 도구가 된다.
 * ⚠ **응답 시간으로 계정 존재가 새는 것은 알고 둔다.** 가짜 해시로 시간을 맞추면 아무 이메일로나
 *    두드려 우리 CPU를 태울 수 있다. 시도 제한이 재 보는 횟수를 막으므로 안 맞추는 쪽을 골랐다.
 */
export async function verifyPassword(email: string, password: string): Promise<AuthUserRow | null> {
  if (await isLocked(email)) return null;
  const user = await findUserByEmail(email);
  if (user?.passwordHash && (await compare(password, user.passwordHash))) return user;
  await countFailure(email);
  return null;
}
