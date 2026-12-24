import type { Metadata } from "next";
import { AdminPageHeader, AdminShell } from "@/components/layout/AdminPageHeader";
import { requireAdmin } from "@/lib/session";
import { IncomeDesignExplorer } from "@/features/income-design/ui/IncomeDesignExplorer";

export const metadata: Metadata = { title: "배당주 인컴 설계" };

/**
 * 배당주 인컴 설계 — 2번 조각: 후보 탐색(2026-12-24 · 관리자 전용).
 * ⚠ 공개 화면이 아니다. 공개 여부·「추천」 표현·유사투자자문 해당 여부는 운영자가 따로 정한다(CHANGELOG 12/24).
 * ⚠ 데이터는 서버에 없다 — 화면이 운영자가 고른 JSON을 브라우저 안에서만 읽는다(5번 조각에서 D1 업로드로 바뀐다).
 */
export default async function AdminIncomeDesignPage() {
  await requireAdmin("/admin/income-design");
  return (
    <AdminShell>
      <AdminPageHeader
        title="배당주 인컴 설계"
        description="후보 탐색 — 지주·배당 후보를 점수·판정·배당수익률·신뢰도로 거르고 정렬한다. 빈칸은 미확인이다."
      />
      <IncomeDesignExplorer />
    </AdminShell>
  );
}
