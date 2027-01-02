"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { FormError, TextField, inputClass } from "@/components/ui/Input";
import { emptyAuthFormState } from "@/features/auth/form-state";
import { ANSWER_MAX, QUESTION_BODY_MAX, QUESTION_TITLE_MAX } from "@/lib/questions";
import { answerQuestionAction, askQuestionAction } from "../actions";

export function AskForm() {
  const [state, action, pending] = useActionState(askQuestionAction, emptyAuthFormState);
  return (
    <form action={action} className="space-y-4">
      <FormError message={state.error} />
      <TextField id="title" label="제목" type="text" minLength={5} maxLength={QUESTION_TITLE_MAX} required />
      <div>
        <label htmlFor="body" className="mb-1.5 block text-xs font-medium text-muted">
          내용
        </label>
        <textarea id="body" name="body" rows={5} minLength={10} maxLength={QUESTION_BODY_MAX} required className={inputClass} />
        <p className="mt-1.5 text-[11px] text-muted">
          운영자가 확인한 뒤 공개됩니다. 계좌번호, 연락처, 보유 금액은 적지 마세요.
        </p>
      </div>
      <Button type="submit" variant="gold" disabled={pending}>
        {pending ? "올리는 중…" : "질문 올리기"}
      </Button>
    </form>
  );
}

export function AnswerForm({ id, answer, published }: { id: string; answer?: string; published: boolean }) {
  const [state, action, pending] = useActionState(answerQuestionAction, emptyAuthFormState);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <FormError message={state.error} />
      <textarea
        name="answer"
        aria-label="답변"
        rows={5}
        maxLength={ANSWER_MAX}
        defaultValue={answer}
        placeholder="답변"
        required
        className={inputClass}
      />
      <Button type="submit" variant="gold" size="sm" disabled={pending}>
        {pending ? "저장 중…" : published ? "답변 저장" : "답변하고 공개"}
      </Button>
    </form>
  );
}
