"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/Button";
import { FormError, TextField } from "@/components/ui/Input";
import { emptyAuthFormState } from "../form-state";
import { changePasswordAction, disableTwoFactorAction, enableTwoFactorAction } from "../security-actions";
import { CodeField } from "./CodeField";

function Submit({ children, variant = "gold" }: { children: string; variant?: "gold" | "outline" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size="md" disabled={pending}>
      {pending ? "처리 중…" : children}
    </Button>
  );
}

function CurrentPassword({ id }: { id: string }) {
  return (
    <TextField
      id={id}
      name="currentPassword"
      label="현재 비밀번호"
      type="password"
      autoComplete="current-password"
      required
    />
  );
}

export function PasswordForm({ minLength }: { minLength: number }) {
  const [state, action] = useActionState(changePasswordAction, emptyAuthFormState);
  return (
    <form action={action} className="space-y-4">
      <FormError message={state.error} />
      <CurrentPassword id="pw-current" />
      <TextField
        id="newPassword"
        label="새 비밀번호"
        type="password"
        autoComplete="new-password"
        minLength={minLength}
        hint={`${minLength}자 이상. 다른 사이트에서 쓰지 않는 것으로 정하세요.`}
        required
      />
      <TextField
        id="newPasswordAgain"
        label="새 비밀번호 한 번 더"
        type="password"
        autoComplete="new-password"
        minLength={minLength}
        required
      />
      <Submit>비밀번호 바꾸기</Submit>
    </form>
  );
}

export function EnableTwoFactorForm() {
  const [state, action] = useActionState(enableTwoFactorAction, emptyAuthFormState);
  return (
    <form action={action} className="space-y-4">
      <FormError message={state.error} />
      {state.challengeId ? (
        <>
          <input type="hidden" name="challengeId" value={state.challengeId} />
          <CodeField />
          <Submit>코드 확인하고 켜기</Submit>
        </>
      ) : (
        <>
          <TextField
            id="twoFactorEmail"
            label="코드를 받을 메일"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
          />
          <CurrentPassword id="on-current" />
          <Submit>확인 코드 보내기</Submit>
        </>
      )}
    </form>
  );
}

export function DisableTwoFactorForm() {
  const [state, action] = useActionState(disableTwoFactorAction, emptyAuthFormState);
  return (
    <form action={action} className="space-y-4">
      <FormError message={state.error} />
      <CurrentPassword id="off-current" />
      <Submit variant="outline">2단계 인증 끄기</Submit>
    </form>
  );
}
