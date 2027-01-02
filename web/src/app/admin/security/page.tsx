import type { Metadata } from "next";
import { AdminPageHeader, AdminShell } from "@/components/layout/AdminPageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { findUserById } from "@/features/auth/repository";
import { DisableTwoFactorForm, EnableTwoFactorForm, PasswordForm } from "@/features/auth/ui/SecurityForms";
import { maskEmail } from "@/lib/login-throttle";
import { requireAdmin } from "@/lib/session";
import { minPasswordLength } from "@/lib/two-factor";

export const metadata: Metadata = { title: "로그인 보안" };

export const dynamic = "force-dynamic";

export default async function AdminSecurityPage() {
  const me = await requireAdmin("/admin/security");
  const email = (await findUserById(me.id))?.twoFactorEmail ?? null;

  return (
    <AdminShell>
      <AdminPageHeader
        title="로그인 보안"
        description="관리자 비밀번호와 메일 2단계 인증을 설정합니다."
      />
      <div className="grid gap-5 lg:grid-cols-2 items-start">
        <Card>
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-sm font-semibold text-ink">메일 2단계 인증</h2>
            <Badge tone={email ? "emerald" : "neutral"}>{email ? "켜짐" : "꺼짐"}</Badge>
          </div>
          <p className="mb-4 text-[13px] leading-relaxed text-muted">
            {email
              ? `로그인할 때 ${maskEmail(email)} 로 코드를 보냅니다. 받는 메일을 바꾸려면 껐다가 새 주소로 다시 켜세요.`
              : "켜면 비밀번호를 넣은 뒤 메일로 받은 코드까지 넣어야 로그인됩니다. 코드를 실제로 받아 확인한 뒤에만 켜지고, 켜면 모든 기기에서 로그아웃됩니다."}
          </p>
          {email ? <DisableTwoFactorForm /> : <EnableTwoFactorForm />}
          <p className="mt-4 text-[12px] leading-relaxed text-gray-500">
            메일 계정이 뚫리면 코드도 함께 뚫립니다. 그 메일 계정에도 2단계 인증을 켜 두세요.
          </p>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-ink">비밀번호 변경</h2>
          <p className="mb-4 text-[13px] leading-relaxed text-muted">
            바꾸면 모든 기기에서 로그아웃되고, 새 비밀번호로 다시 로그인합니다.
          </p>
          <PasswordForm minLength={minPasswordLength(email !== null)} />
        </Card>
      </div>

      <Card className="mt-5 text-[12.5px] leading-relaxed text-muted">
        <p>
          비밀번호를 잊었거나 코드 메일을 못 받으면 PC의 <code className="text-gold-400">web</code> 폴더에서{" "}
          <code className="text-gold-400">npm run admin:set -- --remote --reset-2fa</code> 를 실행하세요. 새 비밀번호를
          정하고 2단계 인증을 끕니다.
        </p>
      </Card>
    </AdminShell>
  );
}
