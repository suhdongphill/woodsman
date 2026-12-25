/**
 * 배당주 인컴 설계 — D1 읽기(2026-12-24 · A2).
 * ⚠ 볼트 배치가 IncomeRun을 맨 마지막에 넣으므로, 여기서 고른 실행은 후보가 다 실린 실행이다.
 * ⚠ 실패는 던진다(d1.ts가 분류해 로그를 남긴다). 「실행 없음」(null)과 「읽지 못함」(예외)은 화면이 다르게 보인다.
 */
import { execute, queryAll, queryOne } from "@/lib/d1";
import type { IncomeCandidateRow, IncomeRunRow } from "@/lib/income-design/assemble";
import type { IncomePick } from "@/lib/income-design/picks";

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

export async function loadIncomePicks(): Promise<IncomePick[]> {
  return queryAll<IncomePick>(`SELECT stockCode, name, pickedAt FROM IncomePick ORDER BY pickedAt ASC`);
}

/**
 * 관심 표시를 넣는다. 이미 있으면 처음 표시한 시각을 지킨다.
 * ⚠ 이름은 화면에서 받지 않고 후보군(IncomeCandidate)에서 가져온다. 후보군에 없던 코드면 false.
 */
export async function addIncomePick(stockCode: string, actor: string): Promise<boolean> {
  const row = await queryOne<{ name: string }>(
    `SELECT name FROM IncomeCandidate WHERE stockCode = ? LIMIT 1`,
    [stockCode],
  );
  if (!row) return false;
  await execute(
    `INSERT INTO IncomePick (stockCode, name, pickedAt, pickedBy) VALUES (?, ?, ?, ?)
       ON CONFLICT(stockCode) DO NOTHING`,
    [stockCode, row.name, new Date().toISOString(), actor],
  );
  return true;
}

export async function removeIncomePick(stockCode: string): Promise<void> {
  await execute(`DELETE FROM IncomePick WHERE stockCode = ?`, [stockCode]);
}
