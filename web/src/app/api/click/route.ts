/**
 * 「실제 누름」 집계 — 브라우저의 `PressBeacon`이 부른다(규칙·이유는 `lib/press.ts`).
 *
 * ⚠ 저장하는 것은 (링크, 화면, 날짜, 합계)뿐이다. UA는 봇 판정에만 쓰고 버린다.
 * ⚠ **실제로 있는 대상만** 센다. 확인하지 않으면 없는 링크를 통계표에 얼마든지 만들 수 있다.
 */
import { NextResponse } from "next/server";
import { isBotUserAgent, normalizePath } from "@/lib/analytics";
import { guardBeacon } from "@/lib/beacon-guard";
import { isRecordablePath } from "@/lib/beacon-path";
import { clickDateKey } from "@/lib/outbound";
import { findOutboundDestination } from "@/lib/outbound-destination";
import { recordPress } from "@/lib/outbound-repo";
import { isPressTarget } from "@/lib/press";

export const runtime = "nodejs";
/** ⚠ 정적 생성 금지 — 매 요청마다 실행돼야 한다. */
export const dynamic = "force-dynamic";

const skipped = (reason: string) => NextResponse.json({ ok: true, counted: false, reason });

export async function POST(request: Request) {
  try {
    const guard = await guardBeacon(request, "click");
    if (!guard.ok) return skipped(guard.reason);
    if (isBotUserAgent(request.headers.get("user-agent"))) return skipped("bot");

    const body = (await request.json().catch(() => null)) as { target?: unknown; path?: unknown } | null;
    const target = body?.target;
    if (!isPressTarget(target)) return skipped("bad-target");
    if (!(await findOutboundDestination(target))) return skipped("unknown-target");

    // 화면을 모르면 링크 합계만 올린다 — 누름 자체를 버리지 않는다.
    const path = typeof body?.path === "string" ? normalizePath(body.path) : null;
    await recordPress({
      target,
      date: clickDateKey(new Date()),
      path: path && isRecordablePath(path) ? path : null,
    });
    return NextResponse.json({ ok: true, counted: true });
  } catch (error) {
    console.error("[outbound] 누름 집계 실패", error);
    // 화면에 영향을 주지 않게 200으로 답한다. 실패는 로그로 남는다.
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
