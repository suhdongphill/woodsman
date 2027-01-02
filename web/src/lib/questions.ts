/**
 * 회원 질문의 규칙 — 순수 모듈.
 *
 * ⚠ 질문은 **언제나 승인 뒤 공개**다. 댓글 승인 스위치(moderationOn)와 상관없다 —
 *   질문은 제목까지 검색에 잡히는 독립된 화면이라, 광고나 종목 권유가 먼저 나가면 되돌리기 어렵다.
 */
import { z } from "zod";

export const QUESTION_TITLE_MAX = 80;
export const QUESTION_BODY_MAX = 2000;
export const ANSWER_MAX = 5000;
/** 한 회원이 하루에 올릴 수 있는 질문. 승인하는 사람이 한 명이라 넉넉히 두지 않는다. */
export const MAX_QUESTIONS_PER_DAY = 3;
export const QUESTION_WINDOW_SECONDS = 24 * 60 * 60;

/** 질문 쓰는 곳과 목록에 같은 문장을 쓴다. */
export const QUESTION_RULE =
  "지표 읽는 법, 투자 원칙, 글의 근거를 물어 주세요. 특정 종목을 사거나 팔지 묻는 개별 상담에는 답하지 않습니다.";

export const questionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, "제목을 5자 이상 적어 주세요.")
    .max(QUESTION_TITLE_MAX, `제목은 ${QUESTION_TITLE_MAX}자까지 쓸 수 있습니다.`)
    .transform((v) => v.replace(/\s+/g, " ")),
  body: z
    .string()
    .trim()
    .min(10, "내용을 10자 이상 적어 주세요.")
    .max(QUESTION_BODY_MAX, `내용은 ${QUESTION_BODY_MAX.toLocaleString("ko-KR")}자까지 쓸 수 있습니다.`),
});

export const answerSchema = z
  .string()
  .trim()
  .min(1, "답변을 적어 주세요.")
  .max(ANSWER_MAX, `답변은 ${ANSWER_MAX.toLocaleString("ko-KR")}자까지 쓸 수 있습니다.`);

/** 누가 이 질문을 볼 수 있나 — 승인 전에는 쓴 사람과 운영자만. */
export function canReadQuestion(
  q: { published: boolean; authorUserId?: string },
  viewer: { id: string; role: string } | null,
): boolean {
  if (q.published) return true;
  if (!viewer) return false;
  return viewer.role === "ADMIN" || q.authorUserId === viewer.id;
}
