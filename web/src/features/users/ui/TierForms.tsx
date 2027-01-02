"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/Input";
import {
  ACCESS_LEVELS,
  AREA_KEYS,
  GATED_AREAS,
  LEVEL_LABEL,
  MEMBER_TIERS,
  TIER_LABEL,
  type AccessLevels,
  type MemberTier,
} from "@/lib/member-tier";
import { saveAccessLevelsAction, setTierAction } from "../actions";
import { emptyUserFormState } from "../form-state";

const selectClass = "rounded-lg border border-border bg-bg px-2.5 py-2 text-[13px] text-ink";

/** 화면별 공개 범위 세 개를 한 번에 저장한다. */
export function AccessLevelsForm({ levels }: { levels: AccessLevels }) {
  const [state, action, pending] = useActionState(saveAccessLevelsAction, emptyUserFormState);
  return (
    <form action={action} className="space-y-3">
      <FormError message={state.error ?? null} />
      {AREA_KEYS.map((key) => (
        <label key={key} className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink">
          <span>
            {GATED_AREAS[key].label}
            <span className="block text-[12px] text-muted">{GATED_AREAS[key].detail}</span>
          </span>
          <select key={levels[key]} name={key} defaultValue={levels[key]} className={selectClass}>
            {ACCESS_LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </label>
      ))}
      <Button type="submit" variant="gold" size="sm" disabled={pending}>
        {pending ? "저장 중…" : "공개 범위 저장"}
      </Button>
    </form>
  );
}

export function TierForm({ id, tier, name }: { id: string; tier: MemberTier; name: string }) {
  const [state, action, pending] = useActionState(setTierAction, emptyUserFormState);
  return (
    <form action={action} className="flex items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <select key={tier} name="tier" defaultValue={tier} aria-label={`${name} 등급`} className={selectClass}>
        {MEMBER_TIERS.map((t) => (
          <option key={t} value={t}>
            {TIER_LABEL[t]}
          </option>
        ))}
      </select>
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        변경
      </Button>
      {state.error && <span className="text-[12px] text-red-400">{state.error}</span>}
    </form>
  );
}
