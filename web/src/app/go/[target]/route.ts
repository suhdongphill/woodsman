import { notFound } from "next/navigation";
import { findOutboundDestination } from "@/lib/outbound-destination";

/**
 * 아웃바운드 경유 — 목적지로 넘기기만 한다. **여기서 세지 않는다**(2026-12-27).
 * 클릭은 사람이 누른 순간 `PressBeacon` → `/api/click` 한 곳에서만 센다(이유는 `lib/press.ts`).
 *
 * ⚠ 목적지를 쿼리로 받지 않는다. 등록된 대상만 허용해 오픈 리다이렉트를 막는다.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ target: string }> },
) {
  const { target } = await params;
  const destination = await findOutboundDestination(target);
  if (!destination) notFound();

  return new Response(null, {
    // 302 — 영구 이동이 아니다. 대표 글이 바뀔 수 있으므로 고정되면 곤란하다.
    status: 302,
    headers: {
      location: destination,
      // 대표 글을 바꾸면 바로 따라가야 한다 — 캐시되면 옛 글로 간다.
      "cache-control": "no-store, no-cache, must-revalidate",
      // 외부로 나갈 때 우리 경로가 리퍼러로 새지 않게 한다.
      "referrer-policy": "no-referrer",
    },
  });
}
