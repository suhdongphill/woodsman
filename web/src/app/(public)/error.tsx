"use client";

import { LoadFailure } from "@/components/layout/LoadFailure";

/** 공개 화면 본문이 실패했을 때 — 메뉴와 바닥글은 그대로 남는다. */
export default function PublicError({ error }: { error: Error & { digest?: string } }) {
  return <LoadFailure error={error} />;
}
