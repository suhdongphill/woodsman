"use server";

/**
 * 사용자 관리 액션 — 삭제 · 회원 등급 · 화면별 공개 범위.
 *
 * ⚠ `requireAdmin`을 먼저 부르고, 그다음 **지워도 되는지**를 순수 규칙으로 판단한다
 *    (`lib/user-delete.ts`). 화면의 버튼을 감추는 것만으로는 막을 수 없다 —
 *    폼은 직접 만들어 보낼 수 있다.
 */
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/session";
import { decideUserDelete } from "@/lib/user-delete";
import { ACCESS_LEVELS, AREA_KEYS, MEMBER_TIERS, type AccessLevels } from "@/lib/member-tier";
import { countAdmins, deleteUser, findDeleteTarget, saveAccessLevels, setMemberTier } from "./repository";
import type { UserFormState } from "./form-state";

export async function deleteUserAction(
  _prev: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  const me = await requireAdmin("/admin/users");

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { error: "삭제할 계정을 찾지 못했습니다." };

  const [target, adminCount] = await Promise.all([findDeleteTarget(id), countAdmins()]);
  const decision = decideUserDelete({ target, currentUserId: me.id, adminCount });
  if (!decision.allowed) return { error: decision.reason };

  try {
    await deleteUser(id);
  } catch (error) {
    console.error("[users] 삭제 실패", error);
    return { error: "삭제하지 못했습니다. 잠시 후 다시 시도하세요." };
  }

  // 성공하면 목록에서 그 줄이 사라진다 — 따로 알릴 것이 없다.
  revalidatePath("/admin/users");
  return {};
}

export async function setTierAction(_prev: UserFormState, formData: FormData): Promise<UserFormState> {
  await requireAdmin("/admin/users");
  const tier = MEMBER_TIERS.find((t) => t === formData.get("tier"));
  const id = String(formData.get("id") ?? "");
  if (!tier || !id) return { error: "등급을 다시 골라 주세요." };
  await setMemberTier(id, tier);
  revalidatePath("/admin/users");
  return {};
}

/** ⚠ 모르는 값이 하나라도 있으면 아무것도 저장하지 않는다 — 한 화면만 바뀐 채 끝나지 않게. */
export async function saveAccessLevelsAction(_prev: UserFormState, formData: FormData): Promise<UserFormState> {
  await requireAdmin("/admin/users");
  const picked = AREA_KEYS.map((k) => [k, ACCESS_LEVELS.find((l) => l === formData.get(k))] as const);
  if (picked.some(([, level]) => !level)) return { error: "공개 범위를 다시 골라 주세요." };
  await saveAccessLevels(Object.fromEntries(picked) as AccessLevels);
  revalidatePath("/", "layout");
  return {};
}
