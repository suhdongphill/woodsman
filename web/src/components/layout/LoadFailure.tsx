"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { outboundHref } from "@/lib/outbound";

/**
 * 화면을 그리다 실패했을 때(대개 DB 과부하) 독자가 보는 안내 — `error.tsx` 두 곳이 같이 쓴다.
 *
 * ⚠ 「자료가 없다」처럼 쓰지 않는다. 읽지 못한 것과 값이 없는 것은 다르다(CLAUDE.md §3).
 * ⚠ 다시 불러오기는 `reset()`이 아니라 **새로고침**이다. `reset()`은 서버 자료를 다시 받지 않아
 *    같은 오류가 그대로 다시 그려진다.
 * ⚠ 자동으로 다시 부르지 않는다. DB가 과부하일 때 열린 화면들이 한꺼번에 재시도하면 더 나빠진다.
 * ⚠ 블로그 링크는 `next/link`가 아니라 `<a>`다. 미리 받기가 `/go/`를 두드리면 클릭 집계가 부푼다.
 * ⚠ 오류 원문은 화면에 싣지 않는다. 서버 로그와 잇는 번호(digest)만 보인다.
 */
export function LoadFailure({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error("[화면 오류]", error.digest ?? "번호 없음", error);
  }, [error]);

  return (
    <section
      role="alert"
      className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 py-16 text-center"
    >
      <h1 className="text-2xl font-bold text-ink">지금 화면을 불러오지 못했습니다</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        서버가 잠시 자료를 읽지 못했습니다. 잠시 뒤 다시 불러와 주세요.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button variant="gold" onClick={() => window.location.reload()}>
          다시 불러오기
        </Button>
        <a
          href={outboundHref("tistory")}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center justify-center rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:border-gold-600 hover:bg-cardHover"
        >
          블로그에서 글 읽기
        </a>
      </div>
      {error.digest && <p className="mt-6 text-xs text-muted">오류 번호 {error.digest}</p>}
    </section>
  );
}
