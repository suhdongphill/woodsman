import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { findMemberSince } from "@/features/members/repository";
import { NicknameForm, WithdrawForm } from "@/features/members/ui/MemberForms";
import { formatDate } from "@/lib/format";
import { TIER_LABEL } from "@/lib/member-tier";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "내 정보", robots: { index: false, follow: false } };

export const dynamic = "force-dynamic";

export default async function MePage() {
  const me = await requireUser("/me");
  const since = await findMemberSince(me.id);

  return (
    <div className="mx-auto max-w-lg space-y-5 px-4 py-12 sm:px-6">
      <h1 className="text-xl font-bold text-ink">내 정보</h1>
      <Card>
        <dl className="mb-5 space-y-2 text-[13px]">
          <div className="flex gap-3">
            <dt className="w-16 shrink-0 text-muted">메일</dt>
            <dd className="break-all text-ink">{me.email}</dd>
          </div>
          {me.role !== "ADMIN" && (
            <div className="flex gap-3">
              <dt className="w-16 shrink-0 text-muted">등급</dt>
              <dd className="text-ink">{TIER_LABEL[me.tier]}</dd>
            </div>
          )}
          {since && (
            <div className="flex gap-3">
              <dt className="w-16 shrink-0 text-muted">가입일</dt>
              <dd className="text-ink">{formatDate(since)}</dd>
            </div>
          )}
        </dl>
        <NicknameForm current={me.name ?? ""} />
      </Card>

      {me.role === "ADMIN" ? (
        <p className="text-[13px] text-muted">
          운영자 계정입니다. 비밀번호와 2단계 인증은{" "}
          <Link href="/admin/security" className="text-gold-400 hover:text-gold-500">
            로그인 보안
          </Link>
          에서 바꿉니다.
        </p>
      ) : (
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-ink">회원 탈퇴</h2>
          <p className="mb-4 text-[13px] leading-relaxed text-muted">
            메일, 닉네임, Google 계정 연결을 바로 지웁니다. 작성한 질문과 댓글은 남고 작성자는 「탈퇴한
            회원」으로 바뀝니다. 글까지 지우려면 탈퇴하기 전에{" "}
            <Link href="/privacy" className="text-gold-400 hover:text-gold-500">
              개인정보 처리방침
            </Link>
            의 연락처로 알려 주세요.
          </p>
          <WithdrawForm />
        </Card>
      )}
    </div>
  );
}
