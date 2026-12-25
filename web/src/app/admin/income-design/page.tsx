import type { Metadata } from "next";
import { AdminPageHeader, AdminShell } from "@/components/layout/AdminPageHeader";
import { EmptyState } from "@/components/ui/Card";
import { requireAdmin } from "@/lib/session";
import { assembleModel } from "@/lib/income-design/assemble";
import type { IncomePick } from "@/lib/income-design/picks";
import { loadIncomePicks, loadLatestIncomeRun } from "@/features/income-design/repository";
import { buildGcrmFrame } from "@/lib/gcrm/home-frame";
import { gcrmHomeSnapshots } from "@/features/gcrm/service";
import { loadMacroOverview } from "@/features/macro/service";
import { MacroBackdrop } from "@/features/income-design/ui/MacroBackdrop";
import { IncomeDesignExplorer } from "@/features/income-design/ui/IncomeDesignExplorer";

export const metadata: Metadata = { title: "배당주 인컴 설계" };

/** ⚠ 정적 생성 금지 — 배치가 새 실행을 실어도 화면이 안 바뀐다. */
export const dynamic = "force-dynamic";

/**
 * 배당주 인컴 설계 — 관리자 전용(2026-12-24 · A2). **조립만 한다.**
 * 읽기 `features/income-design/repository.ts` · 조립 `lib/income-design/assemble.ts` · 계산 `lib/income-design/*`.
 * ⚠ 세 상태를 섞지 않는다: 읽지 못함(오류) · 배치가 아직 안 실음(빈 상태) · 실렸는데 모양이 틀림(오류 목록).
 * ⚠ 공개 화면이 아니다. 공개는 `/income`(실제 ISA 보유 ∩ 후보군 · 비중·배당수익률만 — 운영자 결정 12/24).
 */
export default async function AdminIncomeDesignPage() {
  await requireAdmin("/admin/income-design");

  // 조류·바람(참고 표시) — 홈과 같은 로더. ⚠ 못 읽어도 표를 죽이지 않고, 머리가 「읽지 못함」을 말한다.
  const [gcrm, winds] = await Promise.all([
    gcrmHomeSnapshots(),
    loadMacroOverview()
      .then((m) => m.headlines)
      .catch((error) => {
        console.error("[income-design] 거시 지표를 읽지 못했다", error);
        return null;
      }),
  ]);
  const frame = gcrm ? buildGcrmFrame(gcrm.current, gcrm.earlier) : null;

  // ⚠ 관심을 못 읽었다고 표까지 죽이지 않는다. 대신 null로 넘겨 화면이 「읽지 못함」을 말한다(「관심 없음」과 다르다).
  let picks: IncomePick[] | null = null;
  try {
    picks = await loadIncomePicks();
  } catch (error) {
    console.error("[income-design] 관심 표시를 읽지 못했다", error);
  }

  let body: React.ReactNode;
  try {
    const latest = await loadLatestIncomeRun();
    if (!latest) {
      body = (
        <EmptyState
          title="아직 배치가 실은 분석이 없습니다"
          description="볼트 refresh-income.ps1(매일 일일 수집 맨 앞)이 IncomeRun을 실으면 여기에 보입니다."
        />
      );
    } else {
      const r = assembleModel(latest.run, latest.rows);
      if (r.ok) {
        body = <IncomeDesignExplorer model={r.model} picks={picks} />;
      } else {
        console.error("[income-design] 실행을 조립하지 못했다", latest.run.id, r.errors);
        body = (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-[13px] text-red-200">
            <p className="font-medium">실행 {latest.run.id}을(를) 읽었지만 모양이 틀립니다 — {r.errors.length}건</p>
            <ul className="mt-2 list-disc pl-5 text-[12px] space-y-0.5">
              {r.errors.slice(0, 30).map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </div>
        );
      }
    }
  } catch (error) {
    console.error("[income-design] D1에서 분석을 읽지 못했다", error);
    body = (
      <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-[13px] text-red-200">
        분석을 읽지 못했습니다(D1 오류). 「아직 없음」과 다릅니다 — 서버 로그를 확인하세요.
      </div>
    );
  }

  return (
    <AdminShell>
      <AdminPageHeader
        title="배당주 인컴 설계"
        description="ISA에 담을 배당주 후보 — 시스템이 매일 모은 값과 모델 점수로 거르고 정렬한다. 빈칸은 미확인이다."
      />
      <MacroBackdrop frame={frame} winds={winds} />
      {body}
    </AdminShell>
  );
}
