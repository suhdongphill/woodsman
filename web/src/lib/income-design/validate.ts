/**
 * 배당주 인컴 설계 — 변환된 모델 JSON의 모양 검증.
 * 화면이 읽기 전에, 그리고 5번 조각(관리자 업로드)에서 게시 전에 같은 함수를 쓴다.
 * ⚠ 잘못된 데이터는 **무엇이 잘못됐는지 전부** 모아 돌려준다 — 첫 오류에서 멈추면 한 번에 고칠 수 없다.
 */
import type { IncomeModel } from "./types";
import { SCORE_KEYS, SECTORS } from "./types";

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const numOrNull = (v: unknown) => v === null || num(v);

export type ValidationResult = { ok: true; model: IncomeModel } | { ok: false; errors: string[] };

export function validateModel(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const m = raw as Partial<IncomeModel> | null;
  if (!m || typeof m !== "object") return { ok: false, errors: ["모델이 객체가 아닙니다."] };

  if (!m.meta || typeof m.meta.modelAsOf !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(m.meta.modelAsOf))
    errors.push("meta.modelAsOf(기준일 YYYY-MM-DD)가 없습니다.");
  if (!m.meta || typeof m.meta.sha256 !== "string" || m.meta.sha256.length !== 64) errors.push("meta.sha256(원본 파일 해시)이 없습니다.");

  for (const k of SCORE_KEYS) if (!m.weights || !num(m.weights[k])) errors.push(`가중치 「${k}」가 숫자가 아닙니다.`);
  if (!m.params || !num(m.params.penaltyCap)) errors.push("감점 상한(params.penaltyCap)이 없습니다.");

  const companies = Array.isArray(m.companies) ? m.companies : [];
  if (!companies.length) errors.push("후보 기업이 없습니다.");
  const seen = new Set<string>();
  companies.forEach((c, i) => {
    const at = `기업 ${i + 1}번(${c?.name ?? "이름 없음"})`;
    if (!c || typeof c.name !== "string" || !c.name) return errors.push(`${at}: 기업명이 없습니다.`);
    if (seen.has(c.name)) errors.push(`${at}: 기업명이 중복됩니다.`);
    seen.add(c.name);
    if (!SECTORS.includes(c.sector)) errors.push(`${at}: 섹터 「${String(c.sector)}」를 모릅니다.`);
    for (const f of ["dividendYield", "dps", "growth2027", "totalShareholderYield", "pbr", "roe", "marketCapEok"] as const)
      if (!numOrNull(c[f])) errors.push(`${at}: ${f}가 숫자도 빈칸(null)도 아닙니다.`);
    for (const k of SCORE_KEYS)
      if (k !== "flow" && (!c.scores || !num(c.scores[k]) || c.scores[k] < 0 || c.scores[k] > 100))
        errors.push(`${at}: 점수 ${k}가 0~100 숫자가 아닙니다.`);
    if (!c.risk || !["높음", "보통", "낮음"].includes(c.risk.reliability)) errors.push(`${at}: 데이터 신뢰도가 높음·보통·낮음이 아닙니다.`);
    if (c.risk && !numOrNull(c.risk.flowScore)) errors.push(`${at}: 수급 점수가 숫자도 빈칸도 아닙니다.`);
  });

  const portfolios = Array.isArray(m.portfolios) ? m.portfolios : [];
  for (const p of portfolios)
    for (const h of p.holdings ?? [])
      if (!seen.has(h.name)) errors.push(`포트폴리오 「${p.title}」의 종목 「${h.name}」가 후보군에 없습니다.`);

  return errors.length ? { ok: false, errors } : { ok: true, model: m as IncomeModel };
}
