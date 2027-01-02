import { describe, expect, it } from "vitest";
import { loginSchema } from "./schema";

describe("loginSchema", () => {
  it("이메일을 소문자로 정규화한다", () => {
    const parsed = loginSchema.parse({ email: " Me@Example.COM ", password: "x" });
    expect(parsed.email).toBe("me@example.com");
  });

  it("로그인은 비밀번호 길이를 따지지 않는다(기존 계정 보호)", () => {
    expect(loginSchema.safeParse({ email: "a@b.com", password: "1" }).success).toBe(true);
  });

  it("빈 값은 거부한다", () => {
    expect(loginSchema.safeParse({ email: "", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(false);
  });
});
