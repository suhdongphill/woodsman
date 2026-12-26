import { beforeEach, describe, expect, it, vi } from "vitest";

const queryAll = vi.hoisted(() => vi.fn());
vi.mock("@/lib/d1", () => ({ queryAll, queryOne: vi.fn(), execute: vi.fn() }));

import { loadPublishedBriefings } from "./repository";

describe("loadPublishedBriefings — 「없음」과 「못 읽음」을 가른다", () => {
  // ⚠ 중괄호가 있어야 한다 — 모의 함수를 돌려주면 vitest가 정리 함수로 알고 테스트 뒤에 부른다.
  beforeEach(() => {
    queryAll.mockReset();
  });

  it("공개된 것이 없으면 빈 목록이다", async () => {
    queryAll.mockResolvedValue([]);
    await expect(loadPublishedBriefings()).resolves.toEqual([]);
  });

  it("DB를 못 읽으면 빈 목록으로 바꾸지 않고 던진다", async () => {
    queryAll.mockRejectedValue(new Error("D1 overloaded"));
    await expect(loadPublishedBriefings()).rejects.toThrow("D1 overloaded");
  });
});
