import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FONT_PRELOAD_HREF } from "./fonts";

/**
 * ⚠ 폰트 동봉(2026-12-16)은 **파일 · CSS · preload 주소** 셋이 맞아야 한다. 하나만 바뀌면 화면은 뜨지만 글꼴이 조용히
 *   대체 폰트로 떨어진다(CLAUDE.md §3 조용한 실패). 그래서 디스크를 직접 읽어 대조한다(§2-1).
 */
const ROOT = join(__dirname, "..", "..");
const CSS = readFileSync(join(ROOT, "src/app/fonts/noto-sans-kr.css"), "utf8");

describe("폰트 동봉", () => {
  it("preload 주소의 파일이 public에 있고 CSS가 같은 주소를 쓴다", () => {
    expect(existsSync(join(ROOT, "public", FONT_PRELOAD_HREF))).toBe(true);
    expect(CSS).toContain(`url(${FONT_PRELOAD_HREF})`);
  });

  it("CSS가 거는 조각 파일이 모두 있고, 폴더의 woff2는 모두 CSS에 걸려 있다", () => {
    const refs = [...CSS.matchAll(/url\(\.\/noto-sans-kr\/([^)]+\.woff2)\)/g)].map((m) => m[1]);
    const files = readdirSync(join(ROOT, "src/app/fonts/noto-sans-kr")).filter((f) => f.endsWith(".woff2"));
    expect(refs.length).toBe(123);
    expect([...refs].sort()).toEqual([...files].sort());
  });

  it("파일은 진짜 woff2다(앞 4바이트 wOF2)", () => {
    const dir = join(ROOT, "src/app/fonts/noto-sans-kr");
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".woff2"))) {
      expect(readFileSync(join(dir, f)).subarray(0, 4).toString("latin1")).toBe("wOF2");
    }
    expect(readFileSync(join(ROOT, "public", FONT_PRELOAD_HREF)).subarray(0, 4).toString("latin1")).toBe("wOF2");
  });

  it("⚠ 빌드가 구글에서 폰트를 받는 경로(next/font/google)가 다시 생기지 않는다", () => {
    const layout = readFileSync(join(ROOT, "src/app/layout.tsx"), "utf8");
    expect(layout).not.toContain("next/font/google");
    expect(CSS).toContain("--font-noto-sans-kr:");
    expect(existsSync(join(ROOT, "src/app/fonts/noto-sans-kr/OFL.txt"))).toBe(true);
  });
});
