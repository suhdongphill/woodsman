"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormError, TextField } from "@/components/ui/Input";
import { startSignupAction } from "../actions";
import { emptyAuthFormState } from "../form-state";

const BOX = "mt-0.5 h-4 w-4 shrink-0 accent-[var(--w-series-1)]";

/** 닉네임과 동의를 먼저 받고 구글로 보낸다. 동의 없이 구글부터 거치면 그 순간 메일을 받게 된다. */
export function RegisterForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(startSignupAction, emptyAuthFormState);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <FormError message={state.error} />
      <TextField
        id="nickname"
        label="닉네임"
        type="text"
        minLength={2}
        maxLength={20}
        hint="댓글에 보이는 이름입니다. Google에 등록된 이름은 가져오지 않습니다."
        required
      />
      <div className="rounded-xl border border-border px-3.5 py-3 text-[12px] leading-relaxed text-muted">
        <p>받는 정보: Google 계정 식별번호, 메일 주소, 닉네임</p>
        <p>쓰는 목적: 회원 확인, 질문·댓글 작성자 표시, 문의 대응</p>
        <p>보관 기간: 탈퇴할 때까지</p>
        <p>동의하지 않아도 되지만, 그러면 가입할 수 없습니다.</p>
      </div>
      <label className="flex items-start gap-2.5 text-[13px] text-muted">
        <input type="checkbox" name="agree" required className={BOX} />
        <span>
          위 개인정보 수집과 이용에 동의합니다.{" "}
          <Link href="/privacy" target="_blank" className="text-gold-400 hover:text-gold-500">
            처리방침 보기
          </Link>
        </span>
      </label>
      <label className="flex items-start gap-2.5 text-[13px] text-muted">
        <input type="checkbox" name="age" required className={BOX} />
        <span>만 14세 이상입니다.</span>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl border border-border bg-white px-4 py-2.5 text-sm font-medium text-[#1f1f1f] hover:bg-gray-100 disabled:opacity-60"
      >
        {pending ? "이동 중…" : "Google로 가입하기"}
      </button>
    </form>
  );
}
