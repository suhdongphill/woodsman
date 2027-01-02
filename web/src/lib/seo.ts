/**
 * 구조화 데이터(JSON-LD) 생성 — 순수 함수.
 *
 * ## 왜 필요한가
 * 검색엔진은 HTML만 보고 "이 페이지가 무엇인지" 추측한다. 구조화 데이터는 그 추측을
 * 사실로 바꿔 준다. 빵부스러기(BreadcrumbList)는 검색 결과에 경로를 띄우고,
 * 데이터셋(Dataset)은 "지표 데이터를 제공하는 페이지"임을 알린다.
 *
 * ⚠ 여기 담는 내용은 **화면에 실제로 있는 것**과 같아야 한다. 화면에 없는 값을 구조화
 *    데이터에만 넣는 것은 스팸으로 취급돼 색인에서 불이익을 받는다.
 */
import { OWNER_PATH, OWNER_PEN_NAME, OWNER_REAL_NAME } from "./site-owner";
import { absoluteUrl } from "./site-url";

/** 데이터 이용 조건 화면 — Dataset의 `license`가 가리킨다. */
export const DATA_TERMS_PATH = "/data-terms";

export type Crumb = { name: string; path: string };

/** 빵부스러기. 마지막 항목이 현재 페이지다. */
export function breadcrumbJsonLd(crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: absoluteUrl(c.path),
    })),
  };
}

/**
 * 지표 묶음 = 데이터셋.
 * `variableMeasured`에 지표 이름을 넣어 "무엇을 다루는 데이터인가"를 밝힌다.
 *
 * `license`(2026-11-03): Search Console이 「'license' 입력란 누락」을 알렸다.
 * ⚠ 표준 라이선스(CC BY 등) 주소를 넣지 않고 **우리 이용 조건 화면**(`/data-terms`)을 가리킨다.
 *    원자료(FRED·ECOS·Yahoo 등)의 권리는 각 기관에 있어 우리가 통째로 라이선스를 줄 수 없다 —
 *    그 구분은 화면에 적혀 있고, 구조화 데이터는 화면에 있는 것만 말한다(이 파일 맨 위 규칙).
 */
export function datasetJsonLd(input: {
  name: string;
  description: string;
  path: string;
  /** 마지막 갱신일 YYYY-MM-DD */
  dateModified?: string;
  variables: string[];
  /** 원 출처 이름(FRED 등) */
  sources: string[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    ...(input.dateModified ? { dateModified: input.dateModified } : {}),
    isAccessibleForFree: true,
    license: absoluteUrl(DATA_TERMS_PATH),
    creator: { "@type": "Organization", name: "Woodsman", url: absoluteUrl("/") },
    variableMeasured: input.variables,
    ...(input.sources.length
      ? { citation: input.sources.map((s) => ({ "@type": "CreativeWork", name: s })) }
      : {}),
  };
}

/**
 * 용어 사전 = DefinedTermSet (2026-09-14).
 *
 * 용어마다 **앵커 주소**를 준다(`/macro/glossary#prys`). AI 검색이 뜻을 인용할 때
 * 페이지 맨 위가 아니라 **그 용어 자리**를 가리키게 하려는 것이다.
 *
 * ⚠ 뜻 문장은 화면에 있는 것 그대로다. 강조 표시(`**`)는 부르는 쪽이 걷어서 넘긴다(`stripEmphasis`).
 * ⚠ 별칭이 없으면 `alternateName`을 아예 넣지 않는다 — 빈 배열을 만들지 않는다.
 */
export function definedTermSetJsonLd(input: {
  name: string;
  description: string;
  path: string;
  terms: { name: string; description: string; anchor: string; alternateName?: string[] }[];
}) {
  const setUrl = absoluteUrl(input.path);
  return {
    "@context": "https://schema.org",
    "@type": "DefinedTermSet",
    name: input.name,
    description: input.description,
    url: setUrl,
    inLanguage: "ko-KR",
    hasDefinedTerm: input.terms.map((t) => ({
      "@type": "DefinedTerm",
      name: t.name,
      description: t.description,
      url: `${setUrl}#${t.anchor}`,
      termCode: t.anchor,
      inDefinedTermSet: setUrl,
      ...(t.alternateName?.length ? { alternateName: t.alternateName } : {}),
    })),
  };
}

/** 자주 묻는 형태의 설명 — 그룹 상세의 "이게 뭔가요"를 그대로 태운다. */
export function faqJsonLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({
      "@type": "Question",
      name: i.question,
      acceptedAnswer: { "@type": "Answer", text: i.answer },
    })),
  };
}

/**
 * 사이트 자체 = WebSite(+ 발행 주체 Organization). 홈에만 붙인다.
 *
 * ## 왜 홈에 필요한가 (2026-08-31, 재편 Step 5)
 * 지표 묶음 화면은 `Dataset`으로 "무엇을 다루는 데이터인가"를 밝히고 있었는데,
 * **홈에는 구조화 데이터가 하나도 없었다.** 그래서 검색·AI가 "이 사이트가 무엇인가"를
 * 여전히 HTML 추측으로만 알아냈다. 홈의 성격이 계좌에서 콘텐츠로 바뀐 마당에
 * 가장 먼저 정정돼야 할 자리다.
 *
 * ⚠ **없는 기능을 적지 않는다.** 사이트 검색 화면이 없으므로 `potentialAction`
 *    (SearchAction)을 넣지 않는다 — 화면에 없는 것을 구조화 데이터에만 넣으면
 *    스팸으로 취급된다(이 파일 맨 위의 규칙).
 * 발행 주체는 Woodsman(사이트 이름), 만든 사람(founder)은 운영자 실명이다(2027-01-02).
 * ⚠ 지표 개수 같은 **숫자를 적지 않는다.** 정적 문자열이라 늘면 조용히 거짓이 된다
 *    (수를 세어 말하는 자리는 `lib/llms-txt.ts`뿐이고, 거기서는 실제로 센다).
 */
export function websiteJsonLd(input: { name: string; description: string; sameAs?: string[] }) {
  const publisher = {
    "@type": "Organization",
    name: input.name,
    url: absoluteUrl("/"),
    founder: ownerJsonLd(),
    ...(input.sameAs?.length ? { sameAs: input.sameAs } : {}),
  };

  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: input.name,
    url: absoluteUrl("/"),
    description: input.description,
    inLanguage: "ko-KR",
    isAccessibleForFree: true,
    publisher,
  };
}

/**
 * 운영자 = Person. `@id`가 같으면 검색·AI가 어느 화면에서 보든 한 사람으로 잇는다.
 * ⚠ 경력·자격은 `/about` 화면에 적힌 것만 넣는다. 화면에 없는 이력을 여기에만 적지 않는다.
 */
export function ownerJsonLd(sameAs: string[] = []) {
  return {
    "@type": "Person",
    "@id": `${absoluteUrl(OWNER_PATH)}#owner`,
    name: OWNER_REAL_NAME,
    alternateName: OWNER_PEN_NAME,
    url: absoluteUrl(OWNER_PATH),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

/** 소개 화면 = ProfilePage. 「이 사람이 누구인가」의 정본이다. */
export function profileJsonLd(sameAs: string[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: absoluteUrl(OWNER_PATH),
    mainEntity: ownerJsonLd(sameAs),
  };
}

/** 글 한 편 = Article. 누가 언제 썼는지 밝힌다. `url`은 정본 주소(티스토리 글이면 원문)다. */
export function articleJsonLd(input: {
  headline: string;
  description?: string;
  url: string;
  datePublished?: string;
  dateModified?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.headline,
    ...(input.description ? { description: input.description } : {}),
    mainEntityOfPage: input.url,
    ...(input.datePublished ? { datePublished: input.datePublished } : {}),
    ...(input.dateModified ? { dateModified: input.dateModified } : {}),
    inLanguage: "ko-KR",
    author: ownerJsonLd(),
    publisher: { "@type": "Organization", name: OWNER_PEN_NAME, url: absoluteUrl("/") },
  };
}

/** 답변이 달린 질문 한 쪽 = QAPage. ⚠ 답변이 없으면 만들지 않는다(타입이 강제한다). */
export function questionJsonLd(q: {
  id: string;
  title: string;
  body: string;
  authorName: string;
  createdAt: string;
  answer: string;
  answeredAt?: string;
}) {
  const url = absoluteUrl(`/board/${q.id}`);
  return {
    "@context": "https://schema.org",
    "@type": "QAPage",
    mainEntity: {
      "@type": "Question",
      name: q.title,
      text: q.body,
      answerCount: 1,
      datePublished: q.createdAt,
      author: { "@type": "Person", name: q.authorName },
      acceptedAnswer: {
        "@type": "Answer",
        text: q.answer,
        url,
        ...(q.answeredAt ? { datePublished: q.answeredAt } : {}),
        author: ownerJsonLd(),
      },
    },
  };
}
