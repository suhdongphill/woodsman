import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAIL_FROM } from "./mail";
import { canReuse, generateCode, hashCode, MAX_CODE_ATTEMPTS, normalizeCode, passwordProblem } from "./two-factor";

const SECRET = "x".repeat(32);

describe("코드", () => {
  it("언제나 6자리 숫자다", () => {
    for (let i = 0; i < 500; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });
  it("공백과 하이픈은 떼고, 6자리가 아니면 거부한다", () => {
    expect(normalizeCode(" 012 345 ")).toBe("012345");
    expect(normalizeCode("012-345")).toBe("012345");
    expect(normalizeCode("12345")).toBeNull();
    expect(normalizeCode("12345a")).toBeNull();
  });
  it("⚠ 해시는 코드·챌린지·비밀 중 하나만 달라도 달라진다", async () => {
    const base = await hashCode(SECRET, "a", "123456");
    expect(await hashCode(SECRET, "a", "123456")).toBe(base);
    expect(await hashCode(SECRET, "b", "123456")).not.toBe(base);
    expect(await hashCode(SECRET, "a", "123457")).not.toBe(base);
    expect(await hashCode("y".repeat(32), "a", "123456")).not.toBe(base);
    expect(base).not.toContain("123456");
  });
});

describe("다시 보내기", () => {
  const now = new Date("2027-01-02T00:00:30.000Z");
  const row = { createdAt: "2027-01-02T00:00:00.000Z", expiresAt: "2027-01-02T00:10:00.000Z", attempts: 0, target: "a@b.c" };
  it("1분 안이면 보낸 코드를 그대로 쓴다", () => expect(canReuse(row, "a@b.c", now)).toBe(true));
  it("1분이 지났거나, 횟수를 다 썼거나, 받는 주소가 다르면 새로 보낸다", () => {
    expect(canReuse(row, "a@b.c", new Date("2027-01-02T00:01:01.000Z"))).toBe(false);
    expect(canReuse({ ...row, attempts: MAX_CODE_ATTEMPTS }, "a@b.c", now)).toBe(false);
    expect(canReuse(row, "x@b.c", now)).toBe(false);
  });
});

describe("새 비밀번호", () => {
  it("2단계 인증이 꺼져 있으면 15자, 켜져 있으면 8자부터", () => {
    expect(passwordProblem("a".repeat(14), "a".repeat(14), false)).toMatch(/15자/);
    expect(passwordProblem("a".repeat(15), "a".repeat(15), false)).toBeNull();
    expect(passwordProblem("a".repeat(8), "a".repeat(8), true)).toBeNull();
  });
  it("⚠ 길이 상한은 글자가 아니라 바이트로 잰다(한글 24자)", () => {
    expect(passwordProblem("가".repeat(24), "가".repeat(24), false)).toBeNull();
    expect(passwordProblem("가".repeat(25), "가".repeat(25), false)).toMatch(/너무 깁니다/);
  });
  it("두 입력이 다르면 거부한다", () => expect(passwordProblem("a".repeat(15), "b".repeat(15), false)).toMatch(/다릅니다/));
});

it("⚠ 보내는 주소가 wrangler.jsonc의 허용 목록과 같다 — 다르면 모든 코드 메일이 막힌다", () => {
  const conf = readFileSync(join(process.cwd(), "wrangler.jsonc"), "utf8");
  expect(conf).toContain(`"allowed_sender_addresses": ["${MAIL_FROM}"]`);
});
