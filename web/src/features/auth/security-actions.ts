"use server";

/**
 * 관리자 보안 — 비밀번호 변경 · 메일 2단계 인증 켜기/끄기.
 *
 * ⚠ 로그인돼 있어도 **현재 비밀번호를 다시 받는다.** 자리를 비운 사이 열린 화면 하나로
 *    비밀번호를 바꾸거나 2단계 인증을 끌 수 있으면 안 된다.
 */
import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { recordAdminLog } from "@/features/admin-log/repository";
import { signOut } from "@/lib/auth";
import { requireAdmin } from "@/lib/session";
import { passwordProblem } from "@/lib/two-factor";
import { consumeChallenge, issueChallenge } from "./challenge";
import type { AuthFormState } from "./form-state";
import { clearLoginAttempt, setTwoFactorEmail, updatePassword } from "./repository";
import { emailField, firstIssueMessage } from "./schema";
import { verifyPassword } from "./verify";

const WRONG_PASSWORD = "현재 비밀번호가 맞지 않습니다. 여러 번 틀리면 잠시 막힙니다.";
const RELOGIN = "/login?next=%2Fadmin%2Fsecurity";

/** 비밀번호는 앞뒤 공백도 값이다 — 다듬지 않는다. */
function raw(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

async function confirmAdmin(formData: FormData) {
  const me = await requireAdmin("/admin/security");
  const user = me.email ? await verifyPassword(me.email, raw(formData, "currentPassword")) : null;
  if (user) await clearLoginAttempt(user.email);
  return user;
}

export async function changePasswordAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const user = await confirmAdmin(formData);
  if (!user) return { error: WRONG_PASSWORD };
  const next = raw(formData, "newPassword");
  const problem = passwordProblem(next, raw(formData, "newPasswordAgain"), user.twoFactorEmail !== null);
  if (problem) return { error: problem };
  if (next === raw(formData, "currentPassword")) return { error: "지금 비밀번호와 다른 것으로 정하세요." };

  await updatePassword(user.id, await hash(next, 12));
  await recordAdminLog({ actor: user.email, action: "auth.password" });
  await signOut({ redirectTo: RELOGIN });
  return { error: null };
}

/** 1단계: 받을 주소로 코드를 보낸다. 2단계: 그 코드를 확인한 뒤에만 켠다. */
export async function enableTwoFactorAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const challengeId = raw(formData, "challengeId");
  if (challengeId) {
    const me = await requireAdmin("/admin/security");
    const target = await consumeChallenge({
      id: challengeId,
      userId: me.id,
      purpose: "enable",
      code: raw(formData, "code"),
    });
    if (!target) return { challengeId, error: "코드가 맞지 않거나 만료됐습니다." };
    await setTwoFactorEmail(me.id, target);
    await recordAdminLog({ actor: me.email, action: "twofactor.enable" });
    await signOut({ redirectTo: RELOGIN });
    return { error: null };
  }

  const email = emailField.safeParse(raw(formData, "twoFactorEmail"));
  if (!email.success) return { error: firstIssueMessage(email.error) };
  const user = await confirmAdmin(formData);
  if (!user) return { error: WRONG_PASSWORD };
  try {
    return { error: null, challengeId: await issueChallenge({ userId: user.id, purpose: "enable", target: email.data }) };
  } catch (error) {
    console.error("[auth] 2단계 인증 확인 코드를 보내지 못했다", error);
    return { error: "메일을 보내지 못했습니다. 2단계 인증은 켜지지 않았고 로그인 방식은 그대로입니다." };
  }
}

export async function disableTwoFactorAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const user = await confirmAdmin(formData);
  if (!user) return { error: WRONG_PASSWORD };
  await setTwoFactorEmail(user.id, null);
  await recordAdminLog({ actor: user.email, action: "twofactor.disable" });
  revalidatePath("/admin/security");
  return { error: null };
}
