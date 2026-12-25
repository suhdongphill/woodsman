/**
 * AI 사용량의 「이번 달」 — 순수 모듈(2026-12-25).
 *
 * ⚠ 초기화 작업을 따로 돌리지 않는다. 예약이 한 번 빠지면 또 조용히 누적된다. 대신 사용량에 **어느 달의 것인지**를 함께 적고,
 *   읽을 때 달이 다르면 0으로 본다. 쓸 때 달이 다르면 새로 센다(`recordAiUsage`).
 * ⚠ 달의 경계는 사이트의 다른 날짜와 같은 KST다. 제공자의 청구 주기와는 몇 시간 다를 수 있다.
 */
import { seoulDay } from "@/lib/kst";

/** 지금이 속한 달(KST) — `2026-12` */
export function usageMonth(now: Date = new Date()): string {
  return seoulDay(now.toISOString()).slice(0, 7);
}

/** 이번 달에 쓴 토큰. 적힌 달이 다르거나 없으면 이번 달에는 아직 쓰지 않은 것이다. */
export function usedInMonth(row: { tokensUsedThisMonth: number; usageMonth: string | null }, month: string): number {
  return row.usageMonth === month ? row.tokensUsedThisMonth : 0;
}

/** 전역 상한 입력값. ⚠ 빈 값을 「무제한」으로 받지 않는다 — 이 값이 청구서를 막는 마지막 장치다(운영지침). */
export function parseGlobalCap(raw: string): { ok: true; cap: number } | { ok: false; error: string } {
  const text = raw.trim();
  if (text === "") return { ok: false, error: "사이트 전체 상한은 비울 수 없습니다." };
  const cap = Number(text);
  if (!Number.isSafeInteger(cap) || cap < 0) return { ok: false, error: "사이트 전체 상한은 0 이상의 정수여야 합니다." };
  return { ok: true, cap };
}
