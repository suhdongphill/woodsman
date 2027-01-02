/**
 * 메일 2단계 인증 — 규칙과 코드 계산(순수 · DB와 메일을 모른다).
 *
 * ⚠ 코드 원문은 어디에도 저장하지 않는다. 6자리는 경우의 수가 100만뿐이라 그냥 해시하면
 *    표를 본 사람이 바로 되짚는다. 그래서 서버 비밀(AUTH_SECRET)을 섞은 HMAC으로만 남긴다.
 */
export const CODE_TTL_MS = 10 * 60 * 1000;
/** 코드 하나에 허용하는 입력 횟수. 넘으면 그 코드는 못 쓴다. */
export const MAX_CODE_ATTEMPTS = 5;
/** 이 안에 다시 요청하면 새 메일을 보내지 않고 보낸 코드를 그대로 쓴다. */
export const RESEND_AFTER_MS = 60 * 1000;

/**
 * 새 비밀번호 최소 길이. 미국 NIST SP 800-63B-4 기준 —
 * 비밀번호만 쓰면 15자, 2단계 인증과 함께 쓰면 8자.
 */
export function minPasswordLength(twoFactorOn: boolean): number {
  return twoFactorOn ? 8 : 15;
}

/** bcrypt는 72**바이트**까지만 읽고 나머지를 조용히 버린다. 한글은 글자당 3바이트다. */
export const MAX_PASSWORD_BYTES = 72;

/** 새 비밀번호가 안 되는 이유. 괜찮으면 null. */
export function passwordProblem(next: string, again: string, twoFactorOn: boolean): string | null {
  const min = minPasswordLength(twoFactorOn);
  if (next !== again) return "새 비밀번호 두 입력이 서로 다릅니다.";
  if ([...next].length < min) return `새 비밀번호는 ${min}자 이상이어야 합니다.`;
  if (new TextEncoder().encode(next).length > MAX_PASSWORD_BYTES) {
    return "새 비밀번호가 너무 깁니다(영문 72자, 한글 24자까지).";
  }
  return null;
}

/** 000000~999999를 고르게 뽑는다(나머지 연산의 치우침을 버린다). */
export function generateCode(): string {
  const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return String(buf[0] % 1_000_000).padStart(6, "0");
}

/** 메일에서 복사할 때 섞이는 공백·하이픈을 떼고, 6자리 숫자가 아니면 null. */
export function normalizeCode(raw: string): string | null {
  const code = raw.replace(/[\s-]/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}

/** 챌린지 id를 함께 섞어, 다른 챌린지의 해시를 옮겨 쓰지 못하게 한다. */
export async function hashCode(secret: string, challengeId: string, code: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`2fa:${challengeId}:${code}`));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 방금 보낸 코드가 아직 쓸 만하면 새로 보내지 않는다. */
export function canReuse(
  row: { createdAt: string; expiresAt: string; attempts: number; target: string },
  target: string,
  now: Date,
): boolean {
  return (
    row.target === target &&
    row.attempts < MAX_CODE_ATTEMPTS &&
    Date.parse(row.expiresAt) > now.getTime() &&
    now.getTime() - Date.parse(row.createdAt) < RESEND_AFTER_MS
  );
}
