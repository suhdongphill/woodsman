import type { Metadata } from "next";
import Link from "next/link";
import { viewerCanSee } from "@/features/members/access";
import { MemberGate } from "@/features/members/ui/MemberGate";
import { cache } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { DataModeNotice } from "@/components/ui/DataModeNotice";
import { StatTile } from "@/components/ui/StatBar";
import { loadIncomePublic } from "@/features/income-design/public-service";
import { TistoryCta } from "@/features/site/ui/TistoryCta";
import { formatDate } from "@/lib/format";
import { emptyListingRobots } from "@/lib/sitemap";
import { getSiteBasics } from "@/lib/site-settings";

/** ⚠ 정적 생성 금지 — 잔고를 새로 실어도 화면이 안 바뀐다. */
export const dynamic = "force-dynamic";

const load = cache(() => loadIncomePublic(new Date().toISOString().slice(0, 10)));

export async function generateMetadata(): Promise<Metadata> {
  const r = await load();
  return {
    alternates: { canonical: "/income" },
    title: "배당 인컴",
    description: "ISA 계좌에 실제로 담은 배당주의 비중과 배당수익률을 공개합니다. 금액은 공개하지 않습니다.",
    // ⚠ 빈 화면은 색인하지 않는다(사이트맵의 「빈 목록은 넣지 않는다」와 같은 기준)
    robots: emptyListingRobots(r.state === "ok" ? r.view.rows.length : 0),
  };
}

const pct = (v: number) => `${v.toFixed(1)}%`;

/**
 * 배당 인컴 — 실제 ISA 계좌에 담긴 배당주(S5 · 2026-12-25). **조립만 한다.**
 * 판단 `lib/income-design/income-view.ts` · 읽기 `features/income-design/public-service.ts`.
 * ⚠ 비중·배당수익률만 낸다. 점수·판정은 관리자 화면에만 있다(운영자 결정 12/24).
 */
export default async function IncomePage() {
  // ⚠ 배당주 목록도 포트폴리오의 종목별 비중이다 — 같은 범위를 따른다.
  const [result, basics, open] = await Promise.all([load(), getSiteBasics(), viewerCanSee("portfolio")]);

  return (
    <>
      <PageHeader
        eyebrow="INCOME"
        title="배당 인컴"
        description="ISA 계좌에 실제로 담은 배당주입니다. 비중과 배당수익률을 공개하고, 금액은 공개하지 않습니다."
      />
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
        <DataModeNotice mode={basics.dataMode} />
        {result.state !== "ok" ? (
          <Card>
            <p className="text-[13px] text-muted">
              {result.state === "empty"
                ? "아직 공개한 배당주가 없습니다. 잔고가 올라오면 이 자리에 종목별 비중과 배당수익률이 나옵니다."
                : "배당주 목록을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요."}
            </p>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <StatTile
                label="평균 배당수익률(비중 가중)"
                value={result.view.weightedYield === null ? "—" : pct(result.view.weightedYield * 100)}
              />
              <StatTile label="ISA 계좌에서 차지하는 비중" value={pct(result.view.totalPct)} />
              <StatTile label="종목 수" value={`${result.view.rows.length}개`} />
            </div>
            <p className="text-[12.5px] leading-relaxed text-gray-500">
              잔고 {formatDate(result.view.asOf)} 기준
              {result.view.daysOld > 7 && (
                <span className="text-gold-300">
                  {" "}
                  · {result.view.daysOld}일 지난 잔고입니다. 그 뒤에 사고판 것은 들어 있지 않습니다
                </span>
              )}
              {result.view.priceAsOf && ` · 주가 ${formatDate(result.view.priceAsOf)}`}
            </p>
            {!open && <MemberGate area="portfolio" next="/income" />}
            {open && <Card padding="p-0">
              <table className="w-full text-[13px]">
                <caption className="sr-only">ISA 계좌에 담은 배당주의 비중과 배당수익률</caption>
                <thead className="text-left text-[12px] text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">종목</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">계좌 비중</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">배당수익률</th>
                  </tr>
                </thead>
                <tbody>
                  {result.view.rows.map((r) => (
                    <tr key={r.name} className="border-t border-border">
                      <th scope="row" className="px-4 py-3 text-left font-medium text-ink">
                        {r.name}
                        <span className="block text-[11.5px] font-normal text-muted">{r.sector}</span>
                      </th>
                      <td className="px-4 py-3 text-right tabular-nums text-gray-200">{pct(r.weightPct)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-gray-200">
                        {r.dividendYield === null ? "확인 안 됨" : pct(r.dividendYield * 100)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>}
            <p className="text-[12.5px] leading-relaxed text-gray-500">
              비중은 현금을 포함한 ISA 계좌 전체에 대한 비율입니다. 배당수익률은 최근에 지급한 배당을 현재 주가로 나눈
              값이라, 앞으로 받을 배당과 다를 수 있습니다. 매수 권유가 아닙니다. 계좌 전체의 구성은{" "}
              <Link href="/portfolio" className="text-gold-500 hover:text-gold-400">
                대표 포트폴리오
              </Link>
              에 있습니다.
            </p>
          </>
        )}
        <TistoryCta />
      </div>
    </>
  );
}
