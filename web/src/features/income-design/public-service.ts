/**
 * 공개 `/income` 읽기(S5). 「아직 없음」(empty)과 「읽지 못함」(failed)을 나눈다 — 이유는 로그에 남긴다.
 * ⚠ 여기서 나가는 것은 `IncomeView`뿐이다. 모델·후보 원자료를 화면에 넘기지 않는다.
 */
import { queryAll, queryOne } from "@/lib/d1";
import { assembleModel } from "@/lib/income-design/assemble";
import {
  buildIncomeView,
  parseAccountWeights,
  type AccountWeightsRow,
  type IncomeView,
} from "@/lib/income-design/income-view";
import { loadLatestIncomeRun } from "./repository";

/**
 * `/income`에 실제로 보일 종목 수 — 링크와 사이트맵이 「빈 화면으로 보내지 않는다」를 지키는 데만 쓴다.
 * 조건은 `buildIncomeView`와 같다(ISA 최신 잔고 ∩ 최신 후보군 ∩ 공개 · 보유). 후보 원자료(수백 KB)를 읽지 않으려고 SQL로 센다.
 * ⚠ 못 읽으면 0이다 — 링크가 안 보일 뿐 부르는 화면을 죽이지 않는다. 이유는 로그에 남긴다.
 */
export async function countPublicIncome(): Promise<number> {
  try {
    const row = await queryOne<{ n: number }>(
      `SELECT COUNT(*) AS n
         FROM AccountWeights a, json_each(a.holdings) h
         JOIN ModelHolding m ON m.ticker = json_extract(h.value, '$.code') AND m.published = 1 AND m.shares > 0
         JOIN IncomeCandidate c ON c.stockCode = m.ticker
          AND c.runId = (SELECT id FROM IncomeRun ORDER BY collectedAt DESC LIMIT 1)
        WHERE a.accountType = 'ISA'
          AND a.asOf = (SELECT MAX(asOf) FROM AccountWeights WHERE accountType = 'ISA')
          AND json_extract(h.value, '$.weightPct') > 0`,
    );
    return row?.n ?? 0;
  } catch (error) {
    console.error("[income] 공개 종목 수를 세지 못했다 — 링크를 숨긴다", error);
    return 0;
  }
}

export type IncomePublicResult = { state: "ok"; view: IncomeView } | { state: "empty" } | { state: "failed" };

export async function loadIncomePublic(today: string): Promise<IncomePublicResult> {
  try {
    const [account, latest, published] = await Promise.all([
      queryOne<AccountWeightsRow>(
        `SELECT asOf, cashPct, holdings FROM AccountWeights WHERE accountType = 'ISA' ORDER BY asOf DESC LIMIT 1`,
      ),
      loadLatestIncomeRun(),
      queryAll<{ ticker: string }>(
        `SELECT ticker FROM ModelHolding WHERE published = 1 AND shares > 0 AND ticker IS NOT NULL`,
      ),
    ]);
    if (!account || !latest) return { state: "empty" };
    const holdings = parseAccountWeights(account);
    if (!holdings) {
      console.error("[income] 계좌 비율의 모양이 틀리거나 합이 100이 아니다 — 쓰지 않는다", account.asOf);
      return { state: "failed" };
    }
    const model = assembleModel(latest.run, latest.rows);
    if (!model.ok) {
      console.error("[income] 후보군을 조립하지 못했다", latest.run.id, model.errors);
      return { state: "failed" };
    }
    const view = buildIncomeView({
      asOf: account.asOf,
      holdings,
      companies: model.model.companies,
      publishedCodes: new Set(published.map((p) => p.ticker)),
      today,
    });
    return view.rows.length ? { state: "ok", view } : { state: "empty" };
  } catch (error) {
    console.error("[income] 읽지 못했다", error);
    return { state: "failed" };
  }
}
