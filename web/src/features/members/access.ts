/** 화면별 공개 범위를 읽고, 지금 보는 사람이 상세를 볼 수 있는지 답한다. 판단은 `lib/member-tier`. */
import { cache } from "react";
import { queryOne } from "@/lib/d1";
import {
  AREA_KEYS,
  CLOSED_LEVELS,
  GATED_AREAS,
  canSeeDetail,
  normalizeLevel,
  type AccessLevels,
  type GatedArea,
} from "@/lib/member-tier";
import { currentUser } from "@/lib/session";

export const loadAccessLevels = cache(async (): Promise<AccessLevels> => {
  try {
    const row = await queryOne<Record<string, unknown>>(
      `SELECT accessPortfolio, accessJournal, accessLeaders FROM SiteConfig WHERE id = 'singleton'`,
    );
    if (!row) return CLOSED_LEVELS;
    return Object.fromEntries(AREA_KEYS.map((k) => [k, normalizeLevel(row[GATED_AREAS[k].column])])) as AccessLevels;
  } catch (error) {
    console.error("[access] 공개 범위를 읽지 못했다 — 상세를 닫는다", error);
    return CLOSED_LEVELS;
  }
});

export async function viewerCanSee(area: GatedArea): Promise<boolean> {
  const levels = await loadAccessLevels();
  // 모두에게 여는 화면은 로그인 확인(DB 질의)을 하지 않는다.
  return levels[area] === "PUBLIC" || canSeeDetail(levels[area], await currentUser());
}
