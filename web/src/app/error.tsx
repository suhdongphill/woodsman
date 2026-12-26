"use client";

import { LoadFailure } from "@/components/layout/LoadFailure";

/** 레이아웃까지 실패했거나 관리자 화면이 실패했을 때의 마지막 안내(메뉴 없음). */
export default function RootError({ error }: { error: Error & { digest?: string } }) {
  return <LoadFailure error={error} />;
}
