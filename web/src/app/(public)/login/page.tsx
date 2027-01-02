import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoMark } from "@/components/brand/Logo";
import { FormError } from "@/components/ui/Input";
import { LoginForm } from "@/features/auth/ui/LoginForm";
import { SocialButtons } from "@/features/auth/ui/SocialButtons";
import { safeNextPath } from "@/lib/access";
import { currentUser } from "@/lib/session";
import { getSitePolicy } from "@/lib/site-settings";

export const metadata: Metadata = {
  title: "로그인",
  // 공개 가입을 받지 않는 동안 이 화면은 운영자 전용이므로 검색에 노출하지 않는다.
  robots: { index: false, follow: false },
};

/**
 * 로그인 화면.
 *
 * 공개 가입을 받지 않는 동안 이 화면은 **운영자 전용 진입점**이다.
 * 상단 메뉴에 링크가 없고, 로고를 더블클릭해야 도달한다
 * (`components/brand/Logo.tsx`). 라우트를 숨기지는 않는다 —
 * 주소를 아는 사람이 들어와도 계정이 없으면 아무 일도 일어나지 않기 때문이다.
 *
 * 정책: 관리자 기본 비밀번호 힌트를 절대 표시하지 않는다.
 * 관리자 계정은 시드로만 **만들고**, 비밀번호와 2단계 인증은 `/admin/security`에서 바꾼다.
 * ⚠ 「비밀번호 바꾸기」는 로그인을 먼저 시킨다. 메일만으로 비밀번호를 다시 정하게 하면 메일 하나로
 *    비밀번호와 코드를 둘 다 얻어 2단계 인증이 1단계가 된다. 잊었을 때는 PC에서 `npm run admin:set`.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const [user, policy] = await Promise.all([currentUser(), getSitePolicy()]);

  if (user) {
    // 이미 로그인한 관리자가 로고를 더블클릭하면 홈으로 되돌려 보내지 않는다.
    // 그러면 "아무 일도 일어나지 않았다"로 보여서 진입점이 고장 난 줄 알게 된다.
    // 갈 곳을 따로 지정하지 않았을 때만 관리자 화면으로 보낸다.
    redirect(next === "/" && user.role === "ADMIN" ? "/admin" : next);
  }

  return (
    <div className="mx-auto max-w-md px-4 sm:px-6 py-16">
      <div className="flex flex-col items-center mb-8">
        <LogoMark size={44} />
        <h1 className="mt-4 text-xl font-bold text-ink">
          {policy.signupEnabled ? "로그인" : "운영자 로그인"}
        </h1>
        <p className="mt-1.5 text-[13px] text-muted">
          {policy.signupEnabled
            ? "회원은 가입할 때 쓴 Google 계정으로 로그인합니다."
            : "콘텐츠를 읽는 데는 로그인이 필요하지 않습니다."}
        </p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-6">
        {params.error && (
          <div className="mb-4">
            <FormError message="로그인하지 못했습니다. 이 Google 계정으로는 들어올 수 없거나, 로그인 도중에 취소됐습니다." />
          </div>
        )}
        {policy.signupEnabled ? (
          <>
            <SocialButtons next={next} />
            {/* 운영자만 쓰는 길. 회원이 자기 비밀번호를 찾느라 헤매지 않게 접어 둔다. */}
            <details className="mt-5 border-t border-border pt-4">
              <summary className="cursor-pointer text-[12px] text-muted">운영자 로그인</summary>
              <div className="mt-4">
                <LoginForm next={next} />
              </div>
            </details>
          </>
        ) : (
          <LoginForm next={next} />
        )}
      </div>

      <p className="mt-6 text-center text-[13px] text-muted">
        {policy.signupEnabled ? (
          <>
            아직 계정이 없으신가요?{" "}
            <Link href="/register" className="text-gold-400 hover:text-gold-500">
              회원가입
            </Link>
          </>
        ) : (
          <>
            <Link href="/login?next=%2Fadmin%2Fsecurity" className="text-gold-400 hover:text-gold-500">
              로그인하고 비밀번호 바꾸기
            </Link>
            {" · "}
            <Link href="/" className="text-gold-400 hover:text-gold-500">
              홈으로 돌아가기
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
