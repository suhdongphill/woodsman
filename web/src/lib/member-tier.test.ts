import { describe, expect, it } from "vitest";
import { canSeeDetail, normalizeLevel, normalizeTier } from "./member-tier";

const basic = { role: "USER", tier: "BASIC" } as const;
const full = { role: "USER", tier: "FULL" } as const;
const admin = { role: "ADMIN", tier: "BASIC" } as const;

describe("누가 상세를 보나", () => {
  it.each([
    ["PUBLIC", true, true, true],
    ["BASIC", false, true, true],
    ["FULL", false, false, true],
  ] as const)("%s", (level, guest, b, f) => {
    expect(canSeeDetail(level, null)).toBe(guest);
    expect(canSeeDetail(level, basic)).toBe(b);
    expect(canSeeDetail(level, full)).toBe(f);
    expect(canSeeDetail(level, admin)).toBe(true);
  });
  it("⚠ 모르는 값은 좁은 쪽으로 읽는다", () => {
    expect(normalizeLevel("everyone")).toBe("FULL");
    expect(normalizeLevel(null)).toBe("FULL");
    expect(normalizeTier("VIP")).toBe("BASIC");
  });
});
