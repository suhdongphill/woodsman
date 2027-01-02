"use server";

/**
 * 로그인 · 회원가입 · 로그아웃 서버 액션.
 *
 * 원칙
 *  - role은 절대 폼에서 받지 않는다. 가입은 항상 USER로 고정하고, ADMIN은 시드만 만든다.
 *  - 로그인 실패 사유를 세분화하지 않는다(계정 존재 여부 노출 방지).
 *  - 복귀 경로(next)는 같은 사이트 절대경로만 허용한다(오픈 리다이렉트 방지).
 *  - ⚠ 가입 개방 여부를 **서버에서 다시 확인한다.** 화면에 폼이 없다는 것은 보호가 아니다
 *    — 액션 엔드포인트는 화면과 무관하게 호출된다(2026-08-07 점검에서 잡혔다).
 */
import { AuthError } from "next-auth";
import { hash } from "bcryptjs";
import { createUser } from "./repository";
import { signIn, signOut, TwoFactorMailFailed, TwoFactorRequired } from "@/lib/auth";
import { safeNextPath } from "@/lib/access";
import { emptyAuthFormState, type AuthFormState } from "./form-state";
import { firstIssueMessage, loginSchema, registerSchema } from "./schema";
import { getSitePolicy } from "@/lib/site-settings";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

function checked(formData: FormData, key: string): boolean {
  const v = formData.get(key);
  return v === "on" || v === "true";
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const challengeId = text(formData, "challengeId");
  if (challengeId) {
    try {
      await signIn("credentials", {
        challengeId,
        code: text(formData, "code"),
        redirectTo: safeNextPath(text(formData, "next")),
      });
    } catch (error) {
      if (error instanceof AuthError) {
        return { challengeId, error: "코드가 맞지 않거나 만료됐습니다. 계속 안 되면 처음부터 다시 로그인하세요." };
      }
      throw error;
    }
    return emptyAuthFormState;
  }

  const parsed = loginSchema.safeParse({
    email: text(formData, "email"),
    password: text(formData, "password"),
  });
  if (!parsed.success) return { error: firstIssueMessage(parsed.error) };

  const redirectTo = safeNextPath(text(formData, "next"));

  try {
    await signIn("credentials", { ...parsed.data, redirectTo });
  } catch (error) {
    if (error instanceof TwoFactorRequired) return { error: null, challengeId: error.challengeId };
    if (error instanceof TwoFactorMailFailed) {
      return { error: "로그인 코드를 메일로 보내지 못했습니다. 잠시 뒤 다시 시도하세요." };
    }
    if (error instanceof AuthError) {
      return { error: "이메일 또는 비밀번호가 올바르지 않습니다." };
    }
    // 성공 시 Next.js가 던지는 NEXT_REDIRECT는 여기로 흘려보내야 이동이 완료된다.
    throw error;
  }

  return emptyAuthFormState;
}

export async function registerAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  // ⚠ 화면(/register)이 이미 막지만 액션은 스스로 확인한다.
  //    닫혀 있는데 계정이 생기면 /privacy의 "회원정보를 수집하지 않는다"가 거짓이 된다.
  const policy = await getSitePolicy();
  if (!policy.signupEnabled) {
    console.error("[auth] 가입이 닫힌 상태에서 가입 시도가 들어왔다");
    return { error: "현재 공개 회원가입을 받지 않습니다." };
  }

  const parsed = registerSchema.safeParse({
    name: text(formData, "name"),
    email: text(formData, "email"),
    password: text(formData, "password"),
    agree: checked(formData, "agree"),
  });
  if (!parsed.success) return { error: firstIssueMessage(parsed.error) };

  const { name, email, password } = parsed.data;
  const passwordHash = await hash(password, 12);

  try {
    await createUser({ id: crypto.randomUUID(), email, name, passwordHash });
  } catch {
    // email UNIQUE 위반(동시 가입 포함) — 사유를 구체적으로 나누지 않는다.
    return { error: "이미 가입된 이메일이거나 가입 처리에 실패했습니다." };
  }

  const redirectTo = safeNextPath(text(formData, "next"));

  try {
    await signIn("credentials", { email, password, redirectTo });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "가입은 완료됐습니다. 로그인 화면에서 다시 시도해 주세요." };
    }
    throw error;
  }

  return emptyAuthFormState;
}

export async function socialLoginAction(formData: FormData): Promise<void> {
  const provider = text(formData, "provider");
  const redirectTo = safeNextPath(text(formData, "next"));
  await signIn(provider, { redirectTo });
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
}
