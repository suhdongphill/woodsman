/**
 * 구글 계정으로 들어온 사람을 어떻게 할지 — 순수 규칙.
 *
 * ⚠ 관리자는 구글로 들어올 수 없다. 들어오게 하면 비밀번호와 메일 코드(2단계 인증)를 둘 다 건너뛴다.
 * ⚠ 같은 메일의 계정에 **자동으로 잇지 않는다.** 이미 쓰는 메일이면 거절한다.
 * ⚠ 새 계정은 가입 화면에서 동의와 닉네임을 먼저 받은 경우에만 만든다.
 */
import { PRIVACY_EFFECTIVE } from "./privacy-policy";
import type { Role } from "./access";

/** 가입 화면 → 구글 → 돌아올 때까지 닉네임과 동의를 들고 있는 쿠키(10분 · httpOnly). */
export const SIGNUP_COOKIE = "woodsman_signup";
export const SIGNUP_COOKIE_MAX_AGE = 600;

export type SocialDecision =
  | { kind: "allow" }
  | { kind: "create"; nickname: string }
  | { kind: "reject"; to: string };

export function decideSocialLogin(input: {
  /** 이 구글 계정에 이어진 우리 계정. 없으면 null */
  linkedRole: Role | null;
  emailVerified: boolean;
  /** 같은 메일의 계정이 이미 있는가 */
  emailTaken: boolean;
  signupEnabled: boolean;
  /** 가입 화면에서 동의하고 정한 닉네임. 없으면 null */
  nickname: string | null;
}): SocialDecision {
  if (input.linkedRole === "ADMIN") return { kind: "reject", to: "/login?error=social" };
  if (input.linkedRole === "USER") return { kind: "allow" };
  if (!input.signupEnabled) return { kind: "reject", to: "/register" };
  if (!input.emailVerified || input.emailTaken) return { kind: "reject", to: "/login?error=social" };
  if (!input.nickname) return { kind: "reject", to: "/register?need=agree" };
  return { kind: "create", nickname: input.nickname };
}

/** 쿠키 값. 방침이 바뀐 뒤의 옛 동의는 쓰지 않도록 시행일을 함께 적는다. */
export function packSignup(nickname: string): string {
  return `${PRIVACY_EFFECTIVE}|${encodeURIComponent(nickname)}`;
}

/** 동의한 방침이 지금 방침과 다르거나 모양이 깨졌으면 null. 닉네임 규칙은 부른 쪽이 다시 확인한다. */
export function unpackSignup(value: string | undefined): string | null {
  const [policy, name] = (value ?? "").split("|");
  if (policy !== PRIVACY_EFFECTIVE || !name) return null;
  try {
    return decodeURIComponent(name);
  } catch {
    // 깨진 쿠키는 동의하지 않은 것과 같다 — 가입 화면에서 다시 받는다.
    return null;
  }
}
