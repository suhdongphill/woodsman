import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader, AdminShell } from "@/components/layout/AdminPageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, EmptyState } from "@/components/ui/Card";
import { moderateQuestionAction } from "@/features/questions/actions";
import { loadQuestionsForAdmin } from "@/features/questions/repository";
import { AnswerForm } from "@/features/questions/ui/QuestionForms";
import { formatDateTime } from "@/lib/format";
import { getSitePolicy } from "@/lib/site-settings";

export const metadata: Metadata = { title: "회원 질문" };
export const dynamic = "force-dynamic";

export default async function AdminQuestionsPage() {
  const [policy, questions] = await Promise.all([getSitePolicy(), loadQuestionsForAdmin()]);

  return (
    <AdminShell>
      <AdminPageHeader
        title="회원 질문"
        description="질문은 공개하거나 답변한 것만 사이트에 보입니다. 답변을 저장하면 함께 공개됩니다."
      />
      {!policy.communityEnabled && (
        <p className="mb-5 rounded-xl border border-border bg-card px-4 py-3 text-[13px] text-muted">
          지금은 커뮤니티가 꺼져 있어 질문을 받지 않습니다.{" "}
          <Link href="/admin/comments" className="text-gold-400 hover:text-gold-500">
            댓글 · 정책
          </Link>
          에서 켭니다.
        </p>
      )}
      {questions.length === 0 ? (
        <EmptyState title="아직 질문이 없습니다" />
      ) : (
        <div className="space-y-4">
          {questions.map((q) => (
            <Card key={q.id}>
              <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                <Badge tone={q.published ? "emerald" : "warn"}>{q.published ? "공개" : "확인 대기"}</Badge>
                {!q.answer && <Badge tone="neutral">답변 없음</Badge>}
                {q.authorName} · {formatDateTime(q.createdAt)} · 댓글 {q.commentCount}
              </div>
              <h2 className="text-sm font-semibold text-ink">{q.title}</h2>
              <p className="mb-4 mt-2 whitespace-pre-line break-words text-[13px] text-muted">{q.body}</p>
              <AnswerForm id={q.id} answer={q.answer} published={q.published} />
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-3">
                <form action={moderateQuestionAction}>
                  <input type="hidden" name="id" value={q.id} />
                  <input type="hidden" name="action" value={q.published ? "unpublish" : "publish"} />
                  <Button type="submit" variant="outline" size="sm">
                    {q.published ? "내리기" : "답변 없이 공개"}
                  </Button>
                </form>
                <details className="text-[12px] text-muted">
                  <summary className="cursor-pointer">삭제</summary>
                  <form action={moderateQuestionAction} className="mt-2 flex items-center gap-3">
                    <input type="hidden" name="id" value={q.id} />
                    <input type="hidden" name="action" value="delete" />
                    댓글까지 지워지고 되돌릴 수 없습니다.
                    <Button type="submit" variant="danger" size="sm">
                      삭제
                    </Button>
                  </form>
                </details>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
