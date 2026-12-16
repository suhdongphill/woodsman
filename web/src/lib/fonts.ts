/**
 * 폰트 — 저장소 동봉(2026-12-16).
 *
 * 왜: `next/font/google`은 **빌드할 때마다** 구글에서 Noto Sans KR을 받는다. CI에서 그 요청이 간헐적으로 실패해
 *   배포가 죽었다(`An error occurred in next/font` — 11/7 · 11/25×2 · 12/16). 운영자 결정: 저장소에 동봉.
 * 무엇: 빌드가 받던 같은 파일·같은 @font-face를 `src/app/fonts/noto-sans-kr.css`에 둔다. 조각 123개는 상대 경로라
 *   Next가 지문 붙은 `/_next/static/media/`로 내보내고(영구 캐시), 숫자·영문이 든 **라틴 조각 하나만** `public/fonts/`에
 *   고정 이름으로 두어 `<link rel="preload">`로 미리 부른다(next/font가 하던 일).
 * ⚠ 이름에 파일 지문을 넣었다. 파일을 바꾸면 이름·CSS·이 상수를 함께 고친다 — `fonts.test.ts`가 셋을 대조한다.
 */
export const FONT_PRELOAD_HREF = "/fonts/noto-sans-kr-latin-a2b595637af69bc7.woff2";
