"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/Button";
import { FormError, TextField } from "@/components/ui/Input";
import { loginAction } from "../actions";
import { emptyAuthFormState } from "../form-state";
import { CodeField } from "./CodeField";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="gold" full size="md" disabled={pending}>
      {pending ? "확인 중…" : "로그인"}
    </Button>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, formAction] = useActionState(loginAction, emptyAuthFormState);

  if (state.challengeId) {
    return (
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="challengeId" value={state.challengeId} />
        <FormError message={state.error} />
        <p className="text-[13px] leading-relaxed text-muted">등록된 메일로 로그인 코드를 보냈습니다.</p>
        <CodeField />
        <SubmitButton />
        <p className="text-center text-[12px]">
          {/* 화면 상태를 비우려고 일부러 새로 연다(Link는 같은 화면이라 그대로 남는다) */}
          <a href={`/login?next=${encodeURIComponent(next)}`} className="text-gold-400 hover:text-gold-500">
            처음부터 다시 로그인
          </a>
        </p>
      </form>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <FormError message={state.error} />
      <TextField
        id="email"
        label="이메일"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        required
      />
      <TextField
        id="password"
        label="비밀번호"
        type="password"
        autoComplete="current-password"
        placeholder="••••••••"
        required
      />
      <SubmitButton />
    </form>
  );
}
