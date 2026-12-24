/**
 * 배당주 인컴 설계 — 웹 계산이 엑셀 계산값과 같은지 실제 58개 데이터로 대조한다(1번 조각 · 2026-12-24).
 *
 * 쓰는 법 (web/에서):
 *   python scripts/income-design/xlsx_to_json.py ../docs/holdings-dividend-selection-model.xlsx
 *   npx tsx scripts/income-design/verify.ts
 *
 * ⚠ model.json이 없으면 **실패로 끝난다**(조용히 건너뛰지 않는다). 공개 저장소라 데이터는 커밋하지 않아
 *   CI의 `npm test`에는 넣지 않았다 — 엑셀을 바꿀 때마다 이 스크립트를 직접 돌린다.
 */
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { validateModel } from "../../src/lib/income-design/validate";
import { flowVerdict, scoreAll, weightSum } from "../../src/lib/income-design/score";
import { summarizePortfolio } from "../../src/lib/income-design/portfolio";
import { crossoverYear, cumulativeDividendPer100, yieldOnCost } from "../../src/lib/income-design/growth";

const path = fileURLToPath(new URL("../../data/income-design/model.json", import.meta.url));
if (!existsSync(path)) {
  console.error(`⚠ ${path} 가 없습니다 — 먼저 xlsx_to_json.py로 변환하세요.`);
  process.exit(1);
}
const raw = JSON.parse(readFileSync(path, "utf8"));
const v = validateModel(raw);
if (!v.ok) {
  console.error("⚠ 모델 JSON 검증 실패:\n" + v.errors.join("\n"));
  process.exit(1);
}
const model = v.model;
type ExcelCo = { weighted: number; penalty: number; final: number; rank: number; sectorRank: number; verdict: string; hurdle: string; reliability: string; flowVerdict: string; riskPenaltyReasons: string };
type ExcelPf = { weightSum: number; cashYield: number; tsrConfirmed: number; finalScore: number; penalty: number };
const excel = raw.excel as {
  companies: Record<string, ExcelCo>;
  portfolios: Record<string, ExcelPf>;
  growthScenarios: Record<string, { yoc5: number; yoc10: number; yoc12: number; cumulative10Per100: number }>;
};

const fails: string[] = [];
let checks = 0;
const close = (label: string, a: number | null, b: number | null, tol = 1e-9) => {
  checks++;
  if (a === null || b === null || Math.abs(a - b) > tol) fails.push(`${label}: 웹 ${a} ≠ 엑셀 ${b}`);
};
const same = (label: string, a: unknown, b: unknown) => {
  checks++;
  if (a !== b) fails.push(`${label}: 웹 ${String(a)} ≠ 엑셀 ${String(b)}`);
};

// 1. 기업 58개 · 가중치 100
same("후보 기업 수", model.companies.length, 58);
same("가중치 합계", weightSum(model.weights), 100);

// 2. 기업별 점수
const scored = scoreAll(model.companies, { weights: model.weights, params: model.params });
for (const s of scored) {
  const e = excel.companies[s.company.name];
  const n = s.company.name;
  close(`${n} 가중점수`, s.weighted, e.weighted);
  close(`${n} 감점`, s.penalty, e.penalty);
  close(`${n} 최종점수`, s.final, e.final);
  same(`${n} 전체 순위`, s.rank, e.rank);
  same(`${n} 섹터 내 순위`, s.sectorRank, e.sectorRank);
  same(`${n} 판정`, s.verdict, e.verdict);
  same(`${n} 5% 허들`, s.hurdle, e.hurdle);
  same(`${n} 신뢰도`, s.reliability, e.reliability);
  same(`${n} 수급 판정`, flowVerdict(s.company.risk.foreign20d, s.company.risk.inst20d), e.flowVerdict);
  const reasons = s.flags.length ? s.flags.map((f) => f.label + "; ").join("") : "없음·미확인 중립";
  same(`${n} 감점 사유`, reasons.trim(), e.riskPenaltyReasons.trim()); // 변환기가 엑셀 문자열 끝 공백을 지운다
}

// 3. 미스토홀딩스 — 요청서 기준 「약 53.8점 · 45위 · 주의」
const misto = scored.find((s) => s.company.name === "미스토홀딩스");
close("미스토 최종점수(≈53.8)", misto ? Math.round(misto.final * 10) / 10 : null, 53.8, 1e-9);
same("미스토 순위", misto?.rank, 45);
same("미스토 판정", misto?.verdict, "주의");

// 4. 포트폴리오 — 엑셀값 + 요청서 숫자
const expect: Record<string, { y: number; score: number }> = {
  "core-satellite": { y: 4.25, score: 77.3 },
  "cash-5": { y: 5.17, score: 75.7 },
  "total-return": { y: 3.94, score: 77.4 },
};
for (const p of model.portfolios) {
  const s = summarizePortfolio(p.holdings, scored);
  const e = excel.portfolios[p.key];
  same(`${p.key} 찾지 못한 종목`, s.unknownNames.length, 0);
  close(`${p.key} 비중 합계`, s.weightSumPct, e.weightSum);
  close(`${p.key} 가중 현금배당(확인분)`, s.cashYield, e.cashYield);
  close(`${p.key} 가중 현금배당(엑셀식)`, s.cashYieldExcelStyle, e.cashYield);
  close(`${p.key} 총환원(확인분)`, s.tsrConfirmed, e.tsrConfirmed);
  close(`${p.key} 가중 최종점수`, s.finalScore, e.finalScore);
  close(`${p.key} 가중 감점`, s.penalty, e.penalty);
  close(`${p.key} 요청서 수익률 ≈${expect[p.key].y}%`, Math.round((s.cashYield ?? 0) * 10000) / 100, expect[p.key].y);
  close(`${p.key} 요청서 점수 ≈${expect[p.key].score}`, Math.round((s.finalScore ?? 0) * 10) / 10, expect[p.key].score);
}

// 5. 배당 성장 기본 예시
for (const g of model.growthScenarios) {
  const e = excel.growthScenarios[g.label];
  const gr = g.dpsGrowth ?? 0;
  close(`${g.label} 5년 YOC`, yieldOnCost(g.initialYield, gr, 5), e.yoc5);
  close(`${g.label} 10년 YOC`, yieldOnCost(g.initialYield, gr, 10), e.yoc10);
  close(`${g.label} 12년 YOC`, yieldOnCost(g.initialYield, gr, 12), e.yoc12);
  close(`${g.label} 10년 누적`, cumulativeDividendPer100(g.initialYield, gr, 10), e.cumulative10Per100);
}
const [a, b] = model.growthScenarios;
same("YOC 역전 연도", crossoverYear({ initialYield: a.initialYield, dpsGrowth: a.dpsGrowth ?? 0 }, { initialYield: b.initialYield, dpsGrowth: b.dpsGrowth ?? 0 }), 12);

// 6. 미확인 집계(보고용)
const blank = (k: "dividendYield" | "dps" | "growth2027" | "totalShareholderYield" | "pbr" | "roe" | "navDiscount" | "marketCapEok") =>
  model.companies.filter((c) => c[k] === null).length;
const rel = { 높음: 0, 보통: 0, 낮음: 0 } as Record<string, number>;
for (const c of model.companies) rel[c.risk.reliability]++;
console.log(`원본 ${model.meta.sourceFile} · sha256 ${model.meta.sha256.slice(0, 12)} · 기준일 ${model.meta.modelAsOf}`);
console.log(
  `미확인(빈칸) — 배당수익률 ${blank("dividendYield")} · DPS ${blank("dps")} · 2027 성장률 ${blank("growth2027")} · 총환원 ${blank("totalShareholderYield")} · PBR ${blank("pbr")} · ROE ${blank("roe")} · NAV 할인 ${blank("navDiscount")} · 시총 ${blank("marketCapEok")} (58개 중)`,
);
console.log(`데이터 신뢰도 — 높음 ${rel["높음"]} · 보통 ${rel["보통"]} · 낮음 ${rel["낮음"]}`);

if (fails.length) {
  console.error(`\n⚠ 불일치 ${fails.length}건 / 대조 ${checks}건:\n` + fails.join("\n"));
  process.exit(1);
}
console.log(`\n엑셀과 일치 — 대조 ${checks}건 전부 통과`);
