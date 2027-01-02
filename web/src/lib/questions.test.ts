import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canReadQuestion, questionSchema } from "./questions";

describe("질문 입력", () => {
  it("제목의 줄바꿈은 한 칸으로 모은다", () => {
    const r = questionSchema.parse({ title: "장단기\n금리차가  왜", body: "열 글자가 넘는 내용입니다." });
    expect(r.title).toBe("장단기 금리차가 왜");
  });
  it("짧거나 긴 것은 거절한다", () => {
    expect(questionSchema.safeParse({ title: "왜", body: "열 글자가 넘는 내용입니다." }).success).toBe(false);
    expect(questionSchema.safeParse({ title: "제목입니다요", body: "가".repeat(2001) }).success).toBe(false);
  });
});

describe("승인 전 질문은 쓴 사람과 운영자만 본다", () => {
  const q = { published: false, authorUserId: "u1" };
  it("남과 비회원은 못 본다", () => {
    expect(canReadQuestion(q, null)).toBe(false);
    expect(canReadQuestion(q, { id: "u2", role: "USER" })).toBe(false);
  });
  it("쓴 사람과 운영자는 본다", () => {
    expect(canReadQuestion(q, { id: "u1", role: "USER" })).toBe(true);
    expect(canReadQuestion(q, { id: "a", role: "ADMIN" })).toBe(true);
  });
  it("⚠ 탈퇴로 작성자가 비어도 비회원에게 열리지 않는다", () => {
    expect(canReadQuestion({ published: false }, null)).toBe(false);
  });
});

describe("⚠ 질문은 글 목록에 섞이지 않는다", () => {
  /** 홈·RSS·사이트맵·AI 지식이 모두 posts/repository를 읽는다. 조건 하나만 빠져도 승인 전 질문이 샌다. */
  it("posts/repository의 모든 조회가 질문을 뺀다", () => {
    const src = readFileSync(join(process.cwd(), "src/features/posts/repository.ts"), "utf8");
    const reads = [...src.matchAll(/`[^`]*FROM Post\b[^`]*`/g)].map((m) => m[0]).filter((s) => s.includes("SELECT"));
    expect(reads.length).toBeGreaterThan(5);
    // 주소 충돌 검사만 예외다 — 질문의 slug와도 겹치면 안 된다.
    const open = reads.filter((s) => !s.includes("${NOT_QUESTION}") && !s.startsWith("`SELECT slug FROM Post"));
    expect(open).toEqual([]);
  });
});
