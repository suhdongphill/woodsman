"use client";

/**
 * 포트폴리오 고르기 + 계좌별 세후 배당(S7 · 2026-12-25 · 관리자 전용).
 * 안 세 개를 나란히 보고 → 하나를 불러와 비중을 고치면 → 규칙 경고와 세후 배당이 바로 바뀐다(막지 않는다).
 * ⚠ 계산은 `lib/income-design/pick-portfolio.ts`·`portfolio.ts`·`isa-tax.ts`. 투자금은 이 화면에만 있고 저장하지 않는다.
 */
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { cx } from "@/lib/format";
import { compareAccounts } from "@/lib/income-design/isa-tax";
import { autoBasis, dividendConcerns, itemCap, OBJECTIVES, pickPortfolio, type Objective } from "@/lib/income-design/pick-portfolio";
import { bucketOf, ruleWarnings, summarizePortfolio } from "@/lib/income-design/portfolio";
import type { ScoredCompany } from "@/lib/income-design/score";
import type { ModelParams, PortfolioHolding } from "@/lib/income-design/types";
import { weaknesses } from "@/lib/income-design/weakness";

const pct = (v: number | null, d = 2) => (v === null ? "—" : `${(v * 100).toFixed(d)}%`);
const man = (won: number) => `${Math.round(won / 1e4).toLocaleString()}만원`;
const FIELD = "rounded-md border border-border bg-card px-2 py-1 text-right tabular-nums text-gray-200";

export function PortfolioPicker({ scored, params }: { scored: ScoredCompany[]; params: ModelParams }) {
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [skipConcerns, setSkipConcerns] = useState(true);
  const [amountMan, setAmountMan] = useState(10_000);
  const [years, setYears] = useState(3);
  const [isaYears, setIsaYears] = useState(0);
  const [isaPaidMan, setIsaPaidMan] = useState(0);
  /** null = 아직 고르지 않았다(첫 안을 보여 준다) */
  const [draft, setDraft] = useState<{ from: Objective; edited: boolean; holdings: PortfolioHolding[]; cashPct: number } | null>(null);

  const all = useMemo(() => autoBasis(scored), [scored]);
  const base = all.filter((s) => !onlyPicked || s.picked);
  const concerned = base.filter((s) => dividendConcerns(s.company).length);
  const pool = skipConcerns ? base.filter((s) => !dividendConcerns(s.company).length) : base;

  const plans = OBJECTIVES.map((o) => {
    const r = pickPortfolio(pool, params, o.key);
    return { ...o, ...r, sum: summarizePortfolio(r.holdings, all, r.cashPct) };
  });
  const cur = draft ?? { from: plans[0].key, edited: false, holdings: plans[0].holdings, cashPct: plans[0].cashPct };
  const sum = summarizePortfolio(cur.holdings, all, cur.cashPct);
  const warnings = ruleWarnings(sum, params);
  const investment = Math.max(0, amountMan) * 1e4;
  const annual = investment * (sum.cashYield ?? 0);
  const taxes = compareAccounts(investment, annual, years, { elapsedYears: isaYears, paid: Math.max(0, isaPaidMan) * 1e4 });
  const general = taxes[0];

  const edit = (holdings: PortfolioHolding[]) => setDraft({ ...cur, edited: true, holdings });
  const inDraft = new Set(cur.holdings.map((h) => h.name));

  return (
    <div className="space-y-5">
      <Card padding="p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-gray-300">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={skipConcerns} onChange={(e) => { setSkipConcerns(e.target.checked); setDraft(null); }} />
            배당이 불안한 종목 빼기({concerned.length}개)
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={onlyPicked} onChange={(e) => { setOnlyPicked(e.target.checked); setDraft(null); }} />★ 관심 종목에서만
          </label>
          <span className="text-muted">고를 수 있는 후보 {pool.length}개</span>
        </div>
        <p className="mt-2 text-[12px] text-muted">
          불안한 종목 = 최근 배당 축소 · 번 것보다 많이 배당 · 직전 분기나 연간 순손실. 한 종목은 {itemCap(params)}%까지, 업종 비중은
          엑셀 「포트폴리오 규칙」을 따릅니다. 배당수익률은 최근에 실제로 준 배당 기준이고, 앞으로도 준다는 뜻은 아닙니다.
        </p>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => {
          const on = cur.from === p.key;
          const weak = p.sum.lines.filter((l) => weaknesses(l.company).length).length;
          return (
            <Card key={p.key} padding="p-4" className={on ? "ring-1 ring-gold/60" : undefined}>
              <h3 className="font-medium text-ink">{p.label}</h3>
              <p className="mt-0.5 text-[12px] text-muted">{p.why}</p>
              <dl className="mt-3 grid grid-cols-2 gap-y-1 text-[13px] text-gray-400 [&>dd]:text-right [&>dd]:tabular-nums [&>dd]:text-gray-200">
                <dt>배당수익률</dt><dd className="font-medium">{pct(p.sum.cashYield)}</dd>
                <dt>자동 점수</dt><dd>{p.sum.finalScore?.toFixed(1) ?? "—"}</dd>
                <dt>종목 수</dt><dd>{p.sum.count}개</dd>
                <dt>금융지주</dt><dd>{p.sum.buckets["금융지주"].toFixed(1)}%</dd>
                <dt>약점 있는 종목</dt><dd>{weak}개</dd>
              </dl>
              {p.notes.map((n) => <p key={n} className="mt-2 text-[12px] text-yellow-300">⚠ {n}</p>)}
              <button
                type="button"
                onClick={() => setDraft({ from: p.key, edited: false, holdings: p.holdings, cashPct: p.cashPct })}
                className="mt-3 w-full rounded-md border border-border px-2 py-1 text-[12px] text-gray-200 hover:bg-cardHover"
              >
                {on && cur.edited ? "처음 안으로 되돌리기" : on ? "아래에서 보는 중" : "이 안 보기"}
              </button>
            </Card>
          );
        })}
      </div>

      <Card padding="p-4">
        <h3 className="font-medium text-ink">
          {OBJECTIVES.find((o) => o.key === cur.from)?.label} 안{cur.edited && " (고침)"} · 배당수익률 {pct(sum.cashYield)} · 비중 합 {sum.weightSumPct.toFixed(1)}%
        </h3>
        <ul className="mt-2 space-y-1 text-[12px]">
          {warnings.length === 0 && <li className="text-ink">규칙을 벗어난 곳이 없습니다.</li>}
          {warnings.map((w) => <li key={w.key} className={w.level === "경고" ? "text-danger" : "text-yellow-300"}>⚠ {w.message}</li>)}
        </ul>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead className="text-left text-[12px] text-muted">
              <tr>
                <th className="py-1.5 pr-3 font-normal">종목</th><th className="pr-3 font-normal">묶음</th>
                <th className="pr-3 text-right font-normal">비중(%)</th><th className="pr-3 text-right font-normal">배당수익률</th>
                <th className="pr-3 text-right font-normal">자동 점수</th><th className="font-normal">약점</th>
              </tr>
            </thead>
            <tbody>
              {cur.holdings.map((h) => {
                const s = all.find((x) => x.company.name === h.name);
                if (!s) return null;
                const wk = weaknesses(s.company);
                return (
                  <tr key={h.name} className="border-t border-border/60 text-gray-300">
                    <td className="py-1.5 pr-3 text-ink">{s.picked && <span className="text-gold">★ </span>}{h.name}</td>
                    <td className="pr-3">{bucketOf(h.name, s.company.sector)}</td>
                    <td className="pr-3 text-right">
                      <input
                        type="number" min={0} max={100} step={0.1} value={h.weightPct} aria-label={`${h.name} 비중`}
                        onChange={(e) => edit(cur.holdings.map((x) => (x.name === h.name ? { ...x, weightPct: Math.max(0, Number(e.target.value)) } : x)))}
                        className={cx(FIELD, "w-20")}
                      />
                    </td>
                    <td className="pr-3 text-right tabular-nums">{pct(s.company.dividendYield)}</td>
                    <td className="pr-3 text-right tabular-nums">{s.final.toFixed(1)}</td>
                    <td className="text-[12px] text-danger">{wk.length ? wk.map((w) => w.label).join(" · ") : <span className="text-gray-500">찾은 것 없음</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <select
          value="" aria-label="종목 더하기" className="mt-3 rounded-md border border-border bg-card px-2 py-1 text-[12px] text-gray-200"
          onChange={(e) => e.target.value && edit([...cur.holdings, { name: e.target.value, weightPct: 0 }])}
        >
          <option value="">종목 더하기…</option>
          {all.filter((s) => !inDraft.has(s.company.name)).map((s) => (
            <option key={s.company.name} value={s.company.name}>
              {s.company.name} · {pct(s.company.dividendYield)}{dividendConcerns(s.company).length ? " · 배당 불안" : ""}
            </option>
          ))}
        </select>
      </Card>

      <Card padding="p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-gray-300">
          <h3 className="font-medium text-ink">어느 계좌에 담을까 — 세금을 뺀 배당</h3>
          <label className="flex items-center gap-1.5">
            투자금 <input type="number" min={0} step={100} value={amountMan} onChange={(e) => setAmountMan(Number(e.target.value))} className={cx(FIELD, "w-28")} /> 만원
          </label>
          <label className="flex items-center gap-1.5">
            <select value={years} onChange={(e) => setYears(Number(e.target.value))} className={FIELD}>
              {[1, 3, 5, 10].map((n) => <option key={n} value={n}>{n}년</option>)}
            </select>
            보유
          </label>
          <span className="text-muted">한 해 배당(세전) {man(annual)} · 달마다 약 {man(annual / 12)}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-gray-300">
          <span>지금 가진 ISA</span>
          <label className="flex items-center gap-1.5">
            가입한 지
            <select value={isaYears} onChange={(e) => setIsaYears(Number(e.target.value))} className={FIELD}>
              <option value={0}>1년 미만(없음)</option>
              {[1, 2, 3].map((n) => <option key={n} value={n}>{n}년</option>)}
              <option value={4}>4년 이상</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            지금까지 넣은 돈 <input type="number" min={0} step={100} value={isaPaidMan} onChange={(e) => setIsaPaidMan(Number(e.target.value))} className={cx(FIELD, "w-28")} /> 만원
          </label>
          <span className="text-[12px] text-muted">받은 배당은 넣은 돈이 아닙니다</span>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead className="text-left text-[12px] text-muted">
              <tr>
                <th className="py-1.5 pr-3 font-normal">계좌</th><th className="pr-3 text-right font-normal">첫해에 담는 돈</th><th className="pr-3 text-right font-normal">{years}년 세금</th>
                <th className="pr-3 text-right font-normal">세금 뺀 배당</th><th className="pr-3 text-right font-normal">일반 계좌보다</th>
                <th className="font-normal">알아둘 것</th>
              </tr>
            </thead>
            <tbody>
              {taxes.map((t) => (
                <tr key={t.rule.kind} className="border-t border-border/60 text-gray-300">
                  <td className="py-1.5 pr-3 text-ink">{t.rule.label}</td>
                  <td className="pr-3 text-right tabular-nums">{man(t.firstYearDeposit)}</td>
                  <td className="pr-3 text-right tabular-nums">{man(t.tax)}</td>
                  <td className="pr-3 text-right font-medium tabular-nums text-ink">{man(t.net)}</td>
                  <td className="pr-3 text-right tabular-nums">{t === general ? <Badge tone="neutral">기준</Badge> : `+${man(t.net - general.net)}`}</td>
                  <td className="text-[12px] text-muted">
                    {[...(t.exemptUsedUpYears !== null ? [`비과세 한도 ${man(t.rule.exempt ?? 0)}을 약 ${Math.max(1, Math.round(t.exemptUsedUpYears * 12))}개월 만에 다 씁니다`] : []), ...t.notes].join(" · ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[12px] text-muted">
          ISA에는 해마다 2,000만원씩 한도가 생기고 못 쓴 한도는 다음 해로 넘어갑니다. 아직 못 담은 돈은 일반 계좌에 두고 배당 세금을
          15.4% 낸다고 계산했습니다. 일반 계좌의 주식은 ISA로 바로 옮길 수 없어 팔고 다시 사야 하며, 그 비용은 넣지 않았습니다. 이미 ISA에
          든 돈의 배당도 비과세 한도를 함께 쓰는데, 이것도 넣지 않았습니다. 만기가 된 ISA의 돈은 해지한 달의 다음 달 말까지 연간 한도와
          상관없이 생산적금융 ISA로 옮길 수 있습니다.
        </p>
        <p className="mt-2 text-[12px] text-muted">
          세율·한도는 2026-12-26 법령 원문 기준(지방소득세 포함: 일반 15.4% · ISA 한도 초과분 9.9%). ISA의 비과세 한도는 해마다가 아니라
          해지할 때 한 번 적용됩니다. 배당이 해마다 같고 다시 투자하지 않는다고 보았고, 매매 손익은 넣지 않았습니다. 생산적금융 ISA는
          2027년부터 법이 적용되며, 증권사가 언제 여는지와 가입 제한은 가입할 때 확인해야 합니다.
        </p>
      </Card>
    </div>
  );
}
