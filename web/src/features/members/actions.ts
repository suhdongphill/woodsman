"use server";

/** 회원 본인 — 닉네임 바꾸기 · 탈퇴. */
import { revalidatePath } from "next/cache";
import { emptyAuthFormState, type AuthFormState } from "@/features/auth/form-state";
import { firstIssueMessage, nicknameField } from "@/features/auth/schema";
import { deleteUser } from "@/features/users/repository";
import { signOut } from "@/lib/auth";
import { requireUser } from "@/lib/session";
import { updateNickname } from "./repository";

export async function updateNicknameAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const me = await requireUser("/me");
  const nickname = nicknameField.safeParse(formData.get("nickname"));
  if (!nickname.success) return { error: firstIssueMessage(nickname.error) };
  await updateNickname(me.id, nickname.data);
  revalidatePath("/", "layout");
  return emptyAuthFormState;
}

export async function withdrawAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const me = await requireUser("/me");
  // ⚠ 관리자가 여기서 지워지면 아무도 관리 화면을 열 수 없다(lib/user-delete.ts와 같은 이유).
  if (me.role === "ADMIN") return { error: "운영자 계정은 여기서 탈퇴할 수 없습니다." };
  if (formData.get("confirm") !== "on") return { error: "되돌릴 수 없다는 안내를 확인해 주세요." };
  await deleteUser(me.id);
  await signOut({ redirectTo: "/" });
  return emptyAuthFormState;
}
