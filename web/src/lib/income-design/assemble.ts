/**
 * 배당주 인컴 설계 — D1 행(IncomeRun + IncomeCandidate) → IncomeModel(2026-12-24 · A2).
 * ⚠ 순수 함수다. 읽기는 `features/income-design/repository.ts`.
 * ⚠ JSON이 깨졌거나 모양이 틀리면 **무엇이 틀렸는지 전부** 돌려준다(validateModel) — 빈 화면으로 넘기지 않는다.
 */
import type { IncomeModel } from "./types";
import { validateModel, type ValidationResult } from "./validate";

export interface IncomeRunRow {
  id: string;
  modelAsOf: string;
  sourceSha256: string;
  collectedAt: string;
  weights: string;
  params: string;
  meta: string;
}

export interface IncomeCandidateRow {
  stockCode: string;
  ord: number;
  name: string;
  sector: string;
  data: string;
}

function parse(label: string, text: string, errors: string[]): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    errors.push(`${label}: JSON을 읽지 못했습니다(${e instanceof Error ? e.message : String(e)})`);
    return null;
  }
}

export function assembleModel(run: IncomeRunRow, rows: IncomeCandidateRow[]): ValidationResult {
  const errors: string[] = [];
  const weights = parse("가중치", run.weights, errors);
  const params = parse("기준값", run.params, errors);
  const meta = (parse("메타", run.meta, errors) ?? {}) as Record<string, unknown>;
  const companies = [...rows]
    .sort((a, b) => a.ord - b.ord)
    .map((r) => {
      const c = parse(`후보 ${r.name}`, r.data, errors) as Record<string, unknown> | null;
      return c ? ({ ...c, stockCode: r.stockCode } as Record<string, unknown>) : null;
    })
    .filter((c): c is Record<string, unknown> => c !== null);
  if (errors.length) return { ok: false, errors };

  const model = {
    meta: {
      modelAsOf: run.modelAsOf,
      sourceFile: String(meta.sourceFile ?? ""),
      sha256: run.sourceSha256,
      convertedAt: String(meta.convertedAt ?? ""),
      companyCount: companies.length,
      runId: run.id,
      collectedAt: run.collectedAt,
      autoFetchedAt: typeof meta.autoFetchedAt === "string" ? meta.autoFetchedAt : null,
      dartFetchedAt: typeof meta.dartFetchedAt === "string" ? meta.dartFetchedAt : null,
    },
    weights,
    params,
    companies,
    portfolios: Array.isArray(meta.portfolios) ? meta.portfolios : [],
    portfolioExclusionNote: (meta.portfolioExclusionNote as string | null) ?? null,
    growthScenarios: Array.isArray(meta.growthScenarios) ? meta.growthScenarios : [],
    sources: Array.isArray(meta.sources) ? meta.sources : [],
    sourceNotes: Array.isArray(meta.sourceNotes) ? meta.sourceNotes : [],
  } as unknown as IncomeModel;
  return validateModel(model);
}
