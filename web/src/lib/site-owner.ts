/**
 * 운영자 실명 — 순수 모듈(2026-11-15 · 2027-01-02 공개로 바꿈).
 *
 * 실명과 필명을 **늘 같은 표기**(`OWNER_BYLINE`)로 쓴다 — 검색·AI가 두 이름을 한 사람으로 잇게 하려는 것이다.
 *   사이트 이름은 그대로 Woodsman이다.
 * ⚠ 글 **본문**의 관문(`realNameResidue`)은 남긴다. 막는 것은 이름이 아니라 「<이름>님 질문…」 같은 작업 대화가
 *   원고에 섞여 나가는 일이다. 작성자 표시는 본문이 아니라 화면이 붙인다.
 * 계기: 11/15 브리핑 원고 첫 문단에 「<이름>님 질문…」이 들어 있었는데 관문이 실명을 검사하지 않았다
 *   (그날은 제목·SNS 문제로 따로 막혔다 — 그것만 고쳐 다시 올렸으면 실명이 공개될 뻔했다).
 */
export const OWNER_REAL_NAME = "서동필";
export const OWNER_PEN_NAME = "Woodsman";

/** 작성자·운영자를 적는 한 가지 표기 */
export const OWNER_BYLINE = `${OWNER_REAL_NAME}(${OWNER_PEN_NAME})`;

/** 운영자를 소개하는 화면. 작성자 이름은 모두 여기로 잇는다. */
export const OWNER_PATH = "/about";

/** 성을 뺀 이름 — 원고는 「동필님」처럼 이름만 부르는 경우가 많다 */
const GIVEN_NAME = OWNER_REAL_NAME.slice(1);

const REAL_NAME_RE = new RegExp(`${OWNER_REAL_NAME}|${GIVEN_NAME}`, "g");

/** 공개 글에 남은 실명 조각(앞뒤 몇 글자와 함께). 없으면 빈 배열. ⚠ 하나라도 있으면 저장하지 않는다. */
export function realNameResidue(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(REAL_NAME_RE)) {
    const at = m.index ?? 0;
    out.push(text.slice(Math.max(0, at - 6), at + m[0].length + 8).replace(/\s+/g, " ").trim());
  }
  return out;
}
