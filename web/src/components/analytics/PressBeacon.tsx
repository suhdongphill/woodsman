"use client";

/**
 * 「실제 누름」 비콘 — 블로그로 나가는 링크(`/go/…`)를 사람이 누른 순간 한 번 알린다.
 *
 * ⚠ 링크마다 붙이지 않고 문서에서 한 번만 듣는다. 새 링크를 만들 때 집계를 빠뜨리는 사고를 막는다.
 * ⚠ 이동을 막거나 늦추지 않는다. 실패해도 방문자는 그대로 블로그로 간다.
 * ⚠ 보내는 것은 {어느 링크, 어느 화면}뿐이다. 판정 규칙은 `lib/press.ts`.
 */
import { useEffect } from "react";
import { PRESS_REPEAT_MS, isHumanPress, pressTargetFromHref } from "@/lib/press";

export function PressBeacon() {
  useEffect(() => {
    const last = new Map<string, number>();

    const onPress = (event: MouseEvent) => {
      if (!isHumanPress(event, navigator.webdriver === true)) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link) return;
      const target = pressTargetFromHref(link.getAttribute("href") ?? "", window.location.origin);
      if (!target) return;

      const now = Date.now();
      if (now - (last.get(target) ?? 0) < PRESS_REPEAT_MS) return;
      last.set(target, now);

      const body = JSON.stringify({ target, path: window.location.pathname });
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/click", new Blob([body], { type: "application/json" }));
        return;
      }
      void fetch("/api/click", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {
        // 집계 실패가 이동에 영향을 주지 않게 넘긴다(서버가 로그를 남긴다).
      });
    };

    // 캡처 단계에서 듣는다 — 다른 코드가 전파를 막아도 센다. 가운데 단추는 auxclick으로 온다.
    document.addEventListener("click", onPress, true);
    document.addEventListener("auxclick", onPress, true);
    return () => {
      document.removeEventListener("click", onPress, true);
      document.removeEventListener("auxclick", onPress, true);
    };
  }, []);

  return null;
}
