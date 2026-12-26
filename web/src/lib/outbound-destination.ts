/**
 * 경유 대상 → 저장해 둔 목적지(DB 조회 포함). `/go/…` 이동과 `/api/click` 집계가 같이 쓴다.
 *
 * ⚠ 목적지는 **우리가 저장한 값에서만** 나온다(오픈 리다이렉트 방지 · 규칙은 `lib/outbound.ts`).
 */
import { outboundDestinations, resolveOutbound } from "./outbound";
import { getSiteBasics } from "./site-settings";
import { parseBlogTarget } from "./blog/tistory";
import { findPostBySlug } from "@/features/posts/repository";
import { findStockBlogUrl } from "@/features/reports/file-repo";
import { findBlogEntryUrl } from "@/features/blog/repository";

export async function findOutboundDestination(target: string): Promise<string | null> {
  // 글 경유(post-<slug>)는 DB에 저장된 티스토리 원문 URL로만 간다.
  const tistoryUrl = target.startsWith("post-")
    ? (await findPostBySlug(target.slice("post-".length)))?.externalUrl
    : undefined;
  // 종목 보고서 경유(stock-<ticker>)도 같은 규칙이다 — 저장해 둔 원문 URL로만 간다.
  // ⚠ 티커는 문자열로 다룬다. 숫자로 만지면 005930이 5930이 된다.
  const stockUrl = target.startsWith("stock-")
    ? await findStockBlogUrl(target.slice("stock-".length))
    : null;
  // 블로그 글 목록 경유(blog-<번호>)도 같은 규칙이다 — 저장된 목록의 주소로만 간다(숨긴 글은 404).
  const blogId = parseBlogTarget(target);
  const blogUrl = blogId !== null ? await findBlogEntryUrl(blogId) : null;
  // ⚠ 목적지는 /admin/settings에서 바꾼 값을 쓴다. 코드 상수로만 가면
  //    운영자가 블로그 주소를 바꿔도 방문자는 옛 주소로 간다(1순위 목적의 경로다).
  const basics = await getSiteBasics();
  return resolveOutbound(
    target,
    () => tistoryUrl,
    outboundDestinations(basics),
    () => stockUrl,
    () => blogUrl,
  );
}
