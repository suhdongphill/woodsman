/**
 * 자동 채점(auto-score.ts) ↔ 조언자 엑셀 손점수 대조 리포트(S3 · 2026-12-25). 읽기만 한다.
 * 쓰는 법 (web/에서): npx tsx scripts/income-design/compare-auto.ts [볼트 _data 폴더]
 * ⚠ 맞추는 것이 목표가 아니다 — 크게 어긋난 종목을 원인별로 보려는 것이다. 이 결과로 규칙을 끼워 맞추지 않는다.
 */
import { readFileSync } from "node:fs";
import { autoScoreAll, AUTO_SCORE_VERSION, percentile } from "../../src/lib/income-design/auto-score";
import { itemScores, scoreAll } from "../../src/lib/income-design/score";
import { SCORE_KEYS, SCORE_LABELS, type Company, type IncomeModel } from "../../src/lib/income-design/types";

const dir = process.argv[2] ?? "D:/Woodsman/Investor/_data";
const read = (p: string | URL) => JSON.parse(readFileSync(p, "utf8"));
const model = read(new URL("../../data/income-design/model.json", import.meta.url)) as IncomeModel;
const byName = (file: string) => {
  const j = read(`${dir}/${file}`) as { fetchedAt: string; items: Record<string, { name: string }> };
  console.log(`${file} · ${j.fetchedAt}`);
  return new Map(Object.values(j.items).map((i) => [i.name, i]));
};
const auto = byName("income-data.json");
const dart = byName("income-dart.json");
const companies = model.companies.map((c) => ({ ...c, auto: auto.get(c.name) ?? null, dart: dart.get(c.name) ?? null }) as unknown as Company);

const opt = { weights: model.weights, params: model.params };
const hand = scoreAll(companies, opt);
const mine = autoScoreAll(companies, opt);

/** 스피어만 = 순위(동점 가운데)의 피어슨 상관 */
function spearman(pairs: [number, number][]): number {
  const r = [0, 1].map((i) => pairs.map((p) => percentile(p[i], pairs.map((q) => q[i])) ?? 0));
  const m = r.map((x) => x.reduce((a, b) => a + b, 0) / x.length);
  const cov = (i: number, j: number) => r[i].reduce((s, v, n) => s + (v - m[i]) * (r[j][n] - m[j]), 0);
  return cov(0, 1) / Math.sqrt(cov(0, 0) * cov(1, 1));
}

const finals = hand.flatMap((h) => {
  const f = mine.get(h.company.name)!.final;
  return f === null ? [] : [[h.final, f] as [number, number]];
});
console.log(`\n${AUTO_SCORE_VERSION} · 최종점수 순위상관 ${spearman(finals).toFixed(2)} (n=${finals.length})`);
for (const k of SCORE_KEYS) {
  const ps = companies.flatMap((c) => {
    const a = mine.get(c.name)!.items[k].score;
    const { scores, flowScoreImputed } = itemScores(c);
    return a === null || (k === "flow" && flowScoreImputed) ? [] : [[scores[k], a] as [number, number]];
  });
  console.log(`  ${SCORE_LABELS[k]}: ${ps.length > 2 ? spearman(ps).toFixed(2) : "—"} (n=${ps.length})`);
}
const cov = [...mine.values()].map((s) => s.coverage).sort((a, b) => a - b);
console.log(`반영률 최저 ${(cov[0] * 100).toFixed(0)}% · 중앙 ${(cov[cov.length >> 1] * 100).toFixed(0)}% · 최고 ${(cov[cov.length - 1] * 100).toFixed(0)}%`);

const line = (h: (typeof hand)[number]) => {
  const s = mine.get(h.company.name)!;
  const it = SCORE_KEYS.map((k) => `${k.slice(0, 5)} ${s.items[k].score?.toFixed(0) ?? "—"}/${h.scores[k]}`).join(" ");
  return `${h.company.name} 자동 ${s.rank ?? "—"}위 ${s.final?.toFixed(1) ?? "—"} · 엑셀 ${h.rank}위 · 반영 ${(s.coverage * 100).toFixed(0)}% · ${it}${s.flags.length ? ` · −${s.penalty}(${s.flags.map((f) => f.key).join(",")})` : ""}`;
};
const withRank = hand.filter((h) => mine.get(h.company.name)!.rank !== null);
const gap = (h: (typeof hand)[number]) => mine.get(h.company.name)!.rank! - h.rank;
console.log("\n자동 상위 12 (항목 = 자동/엑셀)");
[...withRank].sort((a, b) => mine.get(a.company.name)!.rank! - mine.get(b.company.name)!.rank!).slice(0, 12).forEach((h) => console.log("  " + line(h)));
console.log("\n가장 크게 어긋난 14");
[...withRank].sort((a, b) => Math.abs(gap(b)) - Math.abs(gap(a))).slice(0, 14).forEach((h) => console.log("  " + line(h)));
