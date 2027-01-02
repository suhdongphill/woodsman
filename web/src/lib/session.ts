/**
 * 서버 컴포넌트·서버 액션에서 쓰는 세션 헬퍼.
 *
 * 미들웨어는 1차 방어선일 뿐이다(matcher를 고치는 순간 구멍이 난다).
 * 보호가 필요한 페이지·액션은 여기 헬퍼로 한 번 더 확인한다.
 */
import { cache } from "react";
import { redirect } from "next/navigation";
import { findUserById } from "@/features/auth/repository";
import { auth } from "./auth";
import { normalizeTier, type MemberTier } from "./member-tier";
import { loginPath, normalizeRole, type Role } from "./access";

export type SessionUser = {
  id: string;
  role: Role;
  tier: MemberTier;
  name: string | null;
  email: string | null;
  image: string | null;
};

/**
 * 로그인하지 않았으면 null.
 *
 * ⚠ 토큰만 믿지 않고 DB와 대조한다(로그인한 사람에게만 질의 1번). JWT는 만료 전까지 스스로 유효해서,
 *    이 대조가 없으면 비밀번호를 바꿔도 훔친 로그인이 최대 30일 살아 있고, 지운 계정도 계속 들어온다.
 * ⚠ DB를 못 읽으면 로그인하지 않은 것으로 본다(닫는 쪽) — 로그는 남긴다.
 */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  const user = session?.user;
  if (!user?.id) return null;

  try {
    const row = await findUserById(user.id);
    if (!row || Number(row.sessionEpoch) !== user.epoch) return null;
    return {
      id: row.id,
      role: normalizeRole(row.role),
      tier: normalizeTier(row.tier),
      name: row.name,
      email: row.email,
      image: row.image,
    };
  } catch (error) {
    console.error("[session] 로그인 확인 실패 — 로그인하지 않은 것으로 본다", error);
    return null;
  }
});

/** 로그인 필수 영역. 미인증이면 로그인 화면으로 보낸다. */
export async function requireUser(returnTo: string): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect(loginPath(returnTo));
  return user;
}

/** 관리자 전용 영역. 권한이 없으면 홈으로 보낸다(미들웨어와 같은 규칙). */
export async function requireAdmin(returnTo = "/admin"): Promise<SessionUser> {
  const user = await requireUser(returnTo);
  if (user.role !== "ADMIN") redirect("/");
  return user;
}
