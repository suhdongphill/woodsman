"use server";

/** 배당주 인컴 설계 — 관심 표시 저장(S4). 관리자만 · 공개하지 않는다. ⚠ 이 파일은 async 함수만 export한다. */
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/session";
import { recordAdminLog } from "@/features/admin-log/repository";
import { isStockCode, type PickResult } from "@/lib/income-design/picks";
import { addIncomePick, removeIncomePick } from "./repository";

/** ⚠ 뒤집기(toggle)가 아니라 원하는 상태를 받는다 — 두 번 눌러도, 두 창에서 눌러도 결과가 같다. */
export async function setIncomePickAction(stockCode: string, picked: boolean): Promise<PickResult> {
  const admin = await requireAdmin("/admin/income-design");
  if (!isStockCode(stockCode) || typeof picked !== "boolean") {
    console.error("[income-design] 관심 표시 값이 이상하다 — 바꾸지 않는다", stockCode, picked);
    return { ok: false, message: "값이 올바르지 않아 바꾸지 않았습니다." };
  }
  try {
    if (picked) {
      const added = await addIncomePick(stockCode, admin.email ?? "(알 수 없음)");
      if (!added) return { ok: false, message: "후보군에 없는 종목이라 표시하지 않았습니다." };
    } else {
      await removeIncomePick(stockCode);
    }
  } catch (error) {
    console.error("[income-design] 관심 표시를 저장하지 못했다", stockCode, picked, error);
    return { ok: false, message: "저장하지 못했습니다(D1 오류)." };
  }
  await recordAdminLog({ actor: admin.email, action: picked ? "income.pick" : "income.unpick", target: stockCode });
  revalidatePath("/admin/income-design");
  return { ok: true };
}
