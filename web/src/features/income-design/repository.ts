/**
 * 배당주 인컴 설계 — D1 읽기(2026-12-24 · A2).
 * ⚠ 볼트 배치가 IncomeRun을 맨 마지막에 넣으므로, 여기서 고른 실행은 후보가 다 실린 실행이다.
 * ⚠ 실패는 던진다(d1.ts가 분류해 로그를 남긴다). 「실행 없음」(null)과 「읽지 못함」(예외)은 화면이 다르게 보인다.
 */
import { queryAll, queryOne } from "@/lib/d1";
import type { IncomeCandidateRow, IncomeRunRow } from "@/lib/income-design/assemble";

export async function loadLatestIncomeRun(): Promise<{ run: IncomeRunRow; rows: IncomeCandidateRow[] } | null> {
  const run = await queryOne<IncomeRunRow>(
    `SELECT id, modelAsOf, sourceSha256, collectedAt, weights, params, meta
       FROM IncomeRun ORDER BY collectedAt DESC LIMIT 1`,
  );
  if (!run) return null;
  const rows = await queryAll<IncomeCandidateRow>(
    `SELECT stockCode, ord, name, sector, data FROM IncomeCandidate WHERE runId = ? ORDER BY ord ASC`,
    [run.id],
  );
  return { run, rows };
}
