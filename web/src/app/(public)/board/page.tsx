import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { Card, EmptyState } from "@/components/ui/Card";
import { loadMyPendingQuestions, loadPublicQuestions, type Question } from "@/features/questions/repository";
import { AskForm } from "@/features/questions/ui/QuestionForms";
import { formatDate } from "@/lib/format";
import { QUESTION_RULE } from "@/lib/questions";
import { currentUser } from "@/lib/session";
import { getSitePolicy } from "@/lib/site-settings";

export const metadata: Metadata = {
  alternates: { canonical: "/board" },
  title: "커뮤니티 — 묻고 답하기",
  description: "거시 지표 읽는 법과 투자 원칙을 묻고, 운영자가 답합니다. 답변 아래에서 함께 토의합니다.",
};

/**
 * 개방 여부를 DB에서 읽으므로 정적 생성하지 않는다.
 * ⚠ 닫혀 있으면 404다. 링크만 숨기면 검색엔진과 광고 심사에 「빈 커뮤니티」가 보인다.
 */
export const dynamic = "force-dynamic";

export default async function BoardPage() {
  const policy = await getSitePolicy();
  if (!policy.communityEnabled) notFound();

  const me = await currentUser();
  const [questions, mine] = await Promise.all([loadPublicQuestions(), me ? loadMyPendingQuestions(me.id) : []]);

  return (
    <>
      <PageHeader eyebrow="COMMUNITY" title="묻고 답하기" description={QUESTION_RULE} />
      <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
        {me ? (
          <details className="rounded-2xl border border-border bg-card p-5">
            <summary className="cursor-pointer text-sm font-semibold text-ink">질문 올리기</summary>
            <div className="mt-5">
              <AskForm />
            </div>
          </details>
        ) : (
          <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] text-muted">읽기는 누구나, 질문과 댓글은 회원이 할 수 있습니다.</p>
            {policy.signupEnabled && (
              <LinkButton href="/login?next=%2Fboard" variant="outline" size="sm">
                로그인하고 질문하기
              </LinkButton>
            )}
          </Card>
        )}

        {mine.length > 0 && (
          <section>
            <h2 className="mb-3 text-sm font-semibold text-ink">확인을 기다리는 내 질문</h2>
            <QuestionList questions={mine} />
          </section>
        )}

        {questions.length === 0 ? (
          <EmptyState title="아직 올라온 질문이 없습니다" />
        ) : (
          <QuestionList questions={questions} />
        )}
      </div>
    </>
  );
}

function QuestionList({ questions }: { questions: Question[] }) {
  return (
    <ul className="overflow-hidden rounded-2xl border border-border bg-card">
      {questions.map((q) => (
        <li key={q.id} className="border-b border-border/70 last:border-b-0">
          <Link href={`/board/${q.id}`} className="block px-4 py-3.5 transition-colors hover:bg-cardHover">
            <span className="block text-sm text-ink">{q.title}</span>
            <span className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px] text-muted">
              <Badge tone={q.answer ? "emerald" : "neutral"}>
                {!q.published ? "확인 대기" : q.answer ? "답변 완료" : "답변 대기"}
              </Badge>
              {q.authorName} · {formatDate(q.createdAt)}
              {q.commentCount > 0 && (
                <span className="flex items-center gap-1">
                  <MessageIcon size={12} /> {q.commentCount}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
