import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRightIcon } from "@/components/icons";
import { JsonLd } from "@/components/seo/JsonLd";
import { Button } from "@/components/ui/Button";
import { loadVisibleComments } from "@/features/comments/repository";
import { CommentSection } from "@/features/comments/ui/CommentSection";
import { deleteMyQuestionAction } from "@/features/questions/actions";
import { findQuestion } from "@/features/questions/repository";
import { formatDate } from "@/lib/format";
import { canReadQuestion } from "@/lib/questions";
import { questionJsonLd } from "@/lib/seo";
import { currentUser } from "@/lib/session";
import { OWNER_BYLINE, OWNER_PATH } from "@/lib/site-owner";
import { getSiteFlags, getSitePolicy } from "@/lib/site-settings";

type Props = { params: Promise<{ id: string }> };

/** 개방 여부와 승인 상태를 DB에서 읽으므로 정적 생성하지 않는다. */
export const dynamic = "force-dynamic";

/** ⚠ 제목(메타)과 본문이 같은 문을 지난다 — 승인 전 질문의 제목이 메타로 새지 않게. */
async function load(id: string) {
  const policy = await getSitePolicy();
  if (!policy.communityEnabled) return null;
  const [q, viewer] = await Promise.all([findQuestion(id), currentUser()]);
  return q && canReadQuestion(q, viewer) ? { q, viewer, policy } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load((await params).id);
  if (!found) return { title: "질문을 찾을 수 없습니다" };
  const { q } = found;
  return {
    title: q.title,
    description: (q.answer ?? q.body).replace(/\s+/g, " ").slice(0, 160),
    alternates: { canonical: `/board/${q.id}` },
    // 답이 없는 질문만 있는 쪽은 검색에 내놓지 않는다(찾아온 사람이 얻을 것이 없다).
    ...(q.published && q.answer ? {} : { robots: { index: false, follow: false } }),
  };
}

export default async function QuestionPage({ params }: Props) {
  const found = await load((await params).id);
  if (!found) notFound();
  const { q, viewer, policy } = found;
  const [flags, comments] = await Promise.all([getSiteFlags(), loadVisibleComments(q.id)]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      {q.published && q.answer && <JsonLd data={questionJsonLd({ ...q, answer: q.answer })} />}
      <nav className="mb-6 flex items-center gap-1 text-[11px] text-muted">
        <Link href="/board" className="hover:text-gold-400">
          묻고 답하기
        </Link>
        <ChevronRightIcon size={11} />
        <span>질문</span>
      </nav>

      {!q.published && (
        <p className="mb-5 rounded-xl border border-border bg-card px-4 py-3 text-[13px] text-muted">
          질문을 받았습니다. 운영자가 확인하면 공개되며, 그 전에는 본인에게만 보입니다.
        </p>
      )}

      <h1 className="text-xl font-bold leading-snug text-ink sm:text-2xl">{q.title}</h1>
      <p className="mt-3 border-b border-border pb-5 text-[12px] text-muted">
        {q.authorName} · {formatDate(q.createdAt)}
      </p>
      {/* ⚠ 회원이 쓴 글이다 — 글자로만 그린다. HTML로 바꾸지 않는다. */}
      <p className="mt-6 whitespace-pre-line break-words text-[15px] leading-relaxed text-ink">{q.body}</p>

      {q.answer && (
        <section className="mt-8 rounded-2xl border border-gold-600/30 bg-gold-500/[0.06] p-5">
          <h2 className="text-sm font-semibold text-ink">
            답변 ·{" "}
            <Link href={OWNER_PATH} rel="author" className="text-gold-400 hover:text-gold-500">
              {OWNER_BYLINE}
            </Link>
          </h2>
          <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-relaxed text-ink">{q.answer}</p>
          <p className="mt-4 text-[11px] text-muted">정보 제공을 위한 답변이며 투자 권유가 아닙니다.</p>
        </section>
      )}

      {viewer && viewer.id === q.authorUserId && (
        <details className="mt-5 text-[12px] text-muted">
          <summary className="cursor-pointer">내 질문 지우기</summary>
          <form action={deleteMyQuestionAction} className="mt-3 flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={q.id} />
            답변과 댓글도 함께 지워지고 되돌릴 수 없습니다.
            <Button type="submit" variant="outline" size="sm">
              지우기
            </Button>
          </form>
        </details>
      )}

      {q.published && (
        <CommentSection
          post={{ id: q.id, published: true, commentsEnabled: true }}
          comments={comments}
          policy={flags}
          isLoggedIn={!!viewer}
          open={policy.commentsEnabled}
          showAuthLinks={policy.signupEnabled}
        />
      )}
    </div>
  );
}
