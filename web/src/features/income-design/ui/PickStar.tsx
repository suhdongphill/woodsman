"use client";

/**
 * 관심 표시 별(S4). 저장된 상태(`picked`)만 보여 준다 — 저장이 끝나기 전에 켜진 것처럼 그리지 않는다.
 * ⚠ 실패를 화면에 말한다. 배포 뒤 옛 화면에서 누르면 서버 액션을 찾지 못해 오류 없이 죽던 일이 있었다(11/14 · 11/15).
 */
import { useTransition } from "react";
import { cx } from "@/lib/format";
import { setIncomePickAction } from "../pick-actions";

export function PickStar({
  code,
  name,
  picked,
  onError,
}: {
  code: string | null;
  name: string;
  /** null = 관심 목록을 읽지 못함 */
  picked: boolean | null;
  onError: (message: string | null) => void;
}) {
  const [pending, start] = useTransition();
  const off = picked === null || !code;
  return (
    <button
      type="button"
      disabled={off || pending}
      aria-pressed={picked === true}
      aria-label={`${name} 관심 표시`}
      title={
        off
          ? "관심 목록을 읽지 못해 바꿀 수 없습니다"
          : picked
            ? "관심 해제"
            : "관심 표시(공개되지 않음)"
      }
      onClick={(e) => {
        e.stopPropagation(); // 행 펼치기와 겹치지 않게
        if (off) return;
        onError(null);
        start(async () => {
          try {
            const r = await setIncomePickAction(code, !picked);
            if (!r.ok) onError(`${name}: ${r.message}`);
          } catch (error) {
            console.error("[income-design] 관심 표시 요청 실패", error);
            onError(
              `${name}: 저장하지 못했습니다. 화면이 오래됐을 수 있으니 새로 고친 뒤 다시 눌러 주세요.`,
            );
          }
        });
      }}
      className={cx(
        "px-1.5 py-1 text-[16px] leading-none disabled:opacity-40",
        picked ? "text-gold-400" : "text-gray-500 hover:text-gold-400",
      )}
    >
      {picked ? "★" : "☆"}
    </button>
  );
}
