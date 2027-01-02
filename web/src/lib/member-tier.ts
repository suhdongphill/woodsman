/**
 * 회원 등급(2단계)과 화면별 공개 범위 — 순수 모듈.
 *
 * 등급은 로그인한 사람의 것이고(일반회원 · 정회원), 범위는 화면의 것이다(누구나 · 일반회원부터 · 정회원만).
 * ⚠ 잠그는 것은 **상세**다. 요약은 늘 공개한다 — 검색과 AI가 읽을 것이 남아야 하고,
 *   계좌 공개는 이 사이트의 고유 콘텐츠다(운영지침 §4 「약화시키지 않는다」).
 */
export const MEMBER_TIERS = ["BASIC", "FULL"] as const;
export type MemberTier = (typeof MEMBER_TIERS)[number];
export const TIER_LABEL: Record<MemberTier, string> = { BASIC: "일반회원", FULL: "정회원" };

export const ACCESS_LEVELS = ["PUBLIC", "BASIC", "FULL"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];
export const LEVEL_LABEL: Record<AccessLevel, string> = {
  PUBLIC: "누구나",
  BASIC: "일반회원부터",
  FULL: "정회원만",
};

/** 잠글 수 있는 화면. `detail`은 잠갔을 때 가려지는 것 — 관리자 화면과 독자 안내가 같은 말을 쓴다. */
export const GATED_AREAS = {
  portfolio: { column: "accessPortfolio", label: "포트폴리오", detail: "종목별 비중과 편입 이유" },
  journal: { column: "accessJournal", label: "투자일지", detail: "종목, 매매 이유와 체결가" },
  leaders: { column: "accessLeaders", label: "주도주", detail: "종목별 판정과 지난주 대비 변화" },
} as const;
export type GatedArea = keyof typeof GATED_AREAS;
export const AREA_KEYS = Object.keys(GATED_AREAS) as GatedArea[];

export type AccessLevels = Record<GatedArea, AccessLevel>;

/** ⚠ 설정을 못 읽으면 닫는 쪽이다 — 잠가 둔 것이 장애 때 열리면 안 된다. */
export const CLOSED_LEVELS: AccessLevels = { portfolio: "FULL", journal: "FULL", leaders: "FULL" };

export function normalizeTier(value: unknown): MemberTier {
  return value === "FULL" ? "FULL" : "BASIC";
}

/** 모르는 값은 가장 좁은 범위로 읽는다. */
export function normalizeLevel(value: unknown): AccessLevel {
  return ACCESS_LEVELS.find((l) => l === value) ?? "FULL";
}

export function canSeeDetail(level: AccessLevel, viewer: { role: string; tier: MemberTier } | null): boolean {
  if (level === "PUBLIC") return true;
  if (!viewer) return false;
  return viewer.role === "ADMIN" || level === "BASIC" || viewer.tier === "FULL";
}
