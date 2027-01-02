"use server";

/**
 * 회원 질문 — 올리기·내 질문 지우기(회원), 승인·답변·내리기·지우기(관리자).
 * ⚠ 화면에 폼이 안 보이는 것은 보호가 아니다. 커뮤니티가 닫혀 있으면 여기서도 받지 않는다.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { emptyAuthFormState, type AuthFormState } from "@/features/auth/form-state";
import { firstIssueMessage } from "@/features/auth/schema";
import { windowStart } from "@/lib/comment-throttle";
import { findBannedWord, parseBannedWords } from "@/lib/comments";
import { MAX_QUESTIONS_PER_DAY, QUESTION_WINDOW_SECONDS, answerSchema, questionSchema } from "@/lib/questions";
import { requireAdmin, requireUser } from "@/lib/session";
import { getSiteFlags, getSitePolicy } from "@/lib/site-settings";
import {
  countQuestionsSince,
  createQuestion,
  deleteQuestion,
  findQuestion,
  saveAnswer,
  setQuestionPublished,
} from "./repository";

function refresh(id: string) {
  for (const path of ["/board", `/board/${id}`, "/admin/questions", "/admin"]) revalidatePath(path);
}

export async function askQuestionAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const me = await requireUser("/board");
  const [policy, flags] = await Promise.all([getSitePolicy(), getSiteFlags()]);
  if (!policy.communityEnabled) return { error: "지금은 질문을 받지 않습니다." };

  const parsed = questionSchema.safeParse({ title: formData.get("title"), body: formData.get("body") });
  if (!parsed.success) return { error: firstIssueMessage(parsed.error) };
  if (findBannedWord(`${parsed.data.title}\n${parsed.data.body}`, parseBannedWords(flags.bannedWords))) {
    return { error: "쓸 수 없는 낱말이 들어 있습니다." };
  }
  const recent = await countQuestionsSince(me.id, windowStart(new Date(), QUESTION_WINDOW_SECONDS));
  if (recent >= MAX_QUESTIONS_PER_DAY) {
    return { error: `질문은 하루에 ${MAX_QUESTIONS_PER_DAY}개까지 올릴 수 있습니다.` };
  }

  const id = await createQuestion({ ...parsed.data, userId: me.id, authorName: me.name ?? "회원" });
  refresh(id);
  redirect(`/board/${id}`);
}

export async function deleteMyQuestionAction(formData: FormData): Promise<void> {
  const me = await requireUser("/board");
  const id = String(formData.get("id") ?? "");
  const q = await findQuestion(id);
  if (!q || q.authorUserId !== me.id) {
    console.warn("[questions] 남의 질문을 지우려는 요청을 거절했다", { id });
    return;
  }
  await deleteQuestion(id);
  refresh(id);
  redirect("/board");
}

export async function answerQuestionAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  await requireAdmin("/admin/questions");
  const id = String(formData.get("id") ?? "");
  const answer = answerSchema.safeParse(formData.get("answer"));
  if (!answer.success) return { error: firstIssueMessage(answer.error) };
  if (!(await findQuestion(id))) return { error: "질문을 찾을 수 없습니다." };
  await saveAnswer(id, answer.data);
  refresh(id);
  return emptyAuthFormState;
}

export async function moderateQuestionAction(formData: FormData): Promise<void> {
  await requireAdmin("/admin/questions");
  const id = String(formData.get("id") ?? "");
  const action = formData.get("action");
  if (action === "publish") await setQuestionPublished(id, true);
  else if (action === "unpublish") await setQuestionPublished(id, false);
  else if (action === "delete") await deleteQuestion(id);
  else return console.error("[questions] 알 수 없는 조작", { id, action });
  refresh(id);
}
