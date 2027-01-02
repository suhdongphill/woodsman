import { describe, expect, it } from "vitest";
import { nicknameField } from "@/features/auth/schema";
import { decideSocialLogin, packSignup, unpackSignup } from "./social-login";

const fresh = { linkedRole: null, emailVerified: true, emailTaken: false, signupEnabled: true, nickname: "나무" } as const;

describe("decideSocialLogin", () => {
  it("동의와 닉네임이 있으면 새로 만든다", () => {
    expect(decideSocialLogin(fresh)).toEqual({ kind: "create", nickname: "나무" });
  });
  it("⚠ 관리자는 구글로 못 들어온다 — 2단계 인증을 건너뛰게 된다", () => {
    expect(decideSocialLogin({ ...fresh, linkedRole: "ADMIN" }).kind).toBe("reject");
  });
  it("⚠ 이미 있는 메일(관리자 메일 포함)에 자동으로 잇지 않는다", () => {
    expect(decideSocialLogin({ ...fresh, emailTaken: true })).toEqual({ kind: "reject", to: "/login?error=social" });
  });
  it("확인되지 않은 메일은 거절한다", () => {
    expect(decideSocialLogin({ ...fresh, emailVerified: false }).kind).toBe("reject");
  });
  it("동의 없이 로그인 화면에서 바로 온 새 사람은 가입 화면으로 보낸다", () => {
    expect(decideSocialLogin({ ...fresh, nickname: null })).toEqual({ kind: "reject", to: "/register?need=agree" });
  });
  it("가입이 닫히면 새 사람은 막고, 이미 회원인 사람은 들인다", () => {
    expect(decideSocialLogin({ ...fresh, signupEnabled: false })).toEqual({ kind: "reject", to: "/register" });
    expect(decideSocialLogin({ ...fresh, signupEnabled: false, linkedRole: "USER" })).toEqual({ kind: "allow" });
  });
});

describe("가입 쿠키", () => {
  it("한글 닉네임이 그대로 돌아온다", () => expect(unpackSignup(packSignup("나무|꾼 1"))).toBe("나무|꾼 1"));
  it("옛 방침에 한 동의와 깨진 값은 버린다", () => {
    expect(unpackSignup("2020-01-01|abc")).toBeNull();
    expect(unpackSignup(packSignup("a").replace(/\|.*/, "|%E0%A4%A"))).toBeNull();
    expect(unpackSignup(undefined)).toBeNull();
  });
});

describe("닉네임", () => {
  it("2~20자", () => {
    expect(nicknameField.safeParse("a").success).toBe(false);
    expect(nicknameField.safeParse("가".repeat(21)).success).toBe(false);
    expect(nicknameField.parse("  나무꾼 지망생 ")).toBe("나무꾼 지망생");
  });
  it("⚠ 운영자로 오해할 이름은 막는다(띄어쓰기·대소문자를 바꿔도)", () => {
    for (const n of ["Woodsman", "woods man", "운영자", "관리자2", "ADMIN"]) {
      expect(nicknameField.safeParse(n).success, n).toBe(false);
    }
  });
});
