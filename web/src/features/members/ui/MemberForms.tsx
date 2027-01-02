"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { FormError, TextField } from "@/components/ui/Input";
import { emptyAuthFormState } from "@/features/auth/form-state";
import { updateNicknameAction, withdrawAction } from "../actions";

export function NicknameForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState(updateNicknameAction, emptyAuthFormState);
  return (
    <form action={action} className="space-y-4">
      <FormError message={state.error} />
      <TextField id="nickname" label="닉네임" type="text" defaultValue={current} minLength={2} maxLength={20} required />
      <Button type="submit" variant="gold" disabled={pending}>
        {pending ? "저장 중…" : "닉네임 저장"}
      </Button>
    </form>
  );
}

export function WithdrawForm() {
  const [state, action, pending] = useActionState(withdrawAction, emptyAuthFormState);
  return (
    <form action={action} className="space-y-4">
      <FormError message={state.error} />
      <label className="flex items-start gap-2.5 text-[13px] text-muted">
        <input type="checkbox" name="confirm" required className="mt-0.5 h-4 w-4 accent-[var(--w-series-1)]" />
        <span>탈퇴하면 되돌릴 수 없다는 것을 확인했습니다.</span>
      </label>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "처리 중…" : "회원 탈퇴"}
      </Button>
    </form>
  );
}
