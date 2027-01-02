import { LockIcon } from "@/components/icons";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { loadAccessLevels } from "@/features/members/access";
import { GATED_AREAS, TIER_LABEL, type GatedArea } from "@/lib/member-tier";
import { currentUser } from "@/lib/session";
import { getSitePolicy } from "@/lib/site-settings";

/** 상세가 잠긴 자리 — 무엇이 가려졌고 어떻게 볼 수 있는지 말한다. */
export async function MemberGate({ area, next }: { area: GatedArea; next: string }) {
  const [levels, me, policy] = await Promise.all([loadAccessLevels(), currentUser(), getSitePolicy()]);
  const who = TIER_LABEL[levels[area] === "FULL" ? "FULL" : "BASIC"];
  const q = encodeURIComponent(next);

  return (
    <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted">
        <LockIcon size={16} className="mt-0.5 shrink-0" />
        <span>
          <strong className="text-ink">{GATED_AREAS[area].detail}</strong>: {who}에게 공개합니다.
          {me && " 정회원은 운영자가 지정합니다."}
        </span>
      </p>
      {!me && policy.signupEnabled && (
        <span className="flex shrink-0 gap-2">
          <LinkButton href={`/login?next=${q}`} variant="outline" size="sm">
            로그인
          </LinkButton>
          <LinkButton href={`/register?next=${q}`} variant="gold" size="sm">
            회원가입
          </LinkButton>
        </span>
      )}
    </Card>
  );
}
