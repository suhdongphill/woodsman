import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  breadcrumbJsonLd,
  datasetJsonLd,
  definedTermSetJsonLd,
  faqJsonLd,
  articleJsonLd,
  profileJsonLd,
  websiteJsonLd,
} from "./seo";

describe("구조화 데이터", () => {
  it("빵부스러기는 순서를 1부터 매기고 절대 URL을 쓴다", () => {
    const jsonLd = breadcrumbJsonLd([
      { name: "홈", path: "/" },
      { name: "거시 지표", path: "/macro" },
    ]);
    expect(jsonLd["@type"]).toBe("BreadcrumbList");
    expect(jsonLd.itemListElement[0].position).toBe(1);
    expect(jsonLd.itemListElement[1].position).toBe(2);
    for (const item of jsonLd.itemListElement) {
      // 상대 경로를 넣으면 검색엔진이 무시한다.
      expect(item.item).toMatch(/^https?:\/\//);
    }
  });

  it("데이터셋은 무료 공개와 다루는 지표를 밝힌다", () => {
    const jsonLd = datasetJsonLd({
      name: "금리 지표",
      description: "돈을 빌리는 값",
      path: "/macro/rates",
      dateModified: "2026-08-06",
      variables: ["미국 기준금리", "미 국채 10년"],
      sources: ["FRED"],
    });
    expect(jsonLd["@type"]).toBe("Dataset");
    expect(jsonLd.isAccessibleForFree).toBe(true);
    expect(jsonLd.variableMeasured).toContain("미 국채 10년");
    expect(jsonLd.dateModified).toBe("2026-08-06");
  });

  it("데이터셋은 이용 조건 화면을 license로 가리킨다 — 절대 URL, 그 화면이 실제로 있어야 한다", () => {
    const jsonLd = datasetJsonLd({ name: "x", description: "y", path: "/macro", variables: [], sources: [] });
    expect(jsonLd.license).toMatch(/^https?:\/\/.+\/data-terms$/);
    // 화면이 없는데 license만 가리키면 거짓 주소가 된다.
    expect(existsSync(join(process.cwd(), "src/app/(public)/data-terms/page.tsx"))).toBe(true);
  });

  it("갱신일이 없으면 dateModified를 아예 넣지 않는다 — 빈 날짜를 만들지 않는다", () => {
    const jsonLd = datasetJsonLd({
      name: "x",
      description: "y",
      path: "/macro/rates",
      variables: [],
      sources: [],
    });
    expect("dateModified" in jsonLd).toBe(false);
    expect("citation" in jsonLd).toBe(false);
  });

  it("FAQ는 질문과 답을 짝지어 담는다", () => {
    const jsonLd = faqJsonLd([{ question: "금리가 뭔가요?", answer: "돈의 값입니다." }]);
    expect(jsonLd.mainEntity[0].name).toBe("금리가 뭔가요?");
    expect(jsonLd.mainEntity[0].acceptedAnswer.text).toBe("돈의 값입니다.");
  });
});

describe("용어 사전(DefinedTermSet)", () => {
  const jsonLd = definedTermSetJsonLd({
    name: "거시 용어 사전",
    description: "뜻과 1차 출처",
    path: "/macro/glossary",
    terms: [
      { name: "단위노동비용", description: "하나 만드는 인건비", anchor: "unit-labor-cost", alternateName: ["ULC"] },
      { name: "성장–조달 격차", description: "우리 정의", anchor: "growth-funding-spread", alternateName: [] },
    ],
  });

  it("용어마다 **그 용어 자리**의 절대 주소를 준다 — 인용이 페이지 맨 위가 아니라 그 줄에 닿게", () => {
    expect(jsonLd["@type"]).toBe("DefinedTermSet");
    expect(jsonLd.url).toMatch(/^https?:\/\/.+\/macro\/glossary$/);
    expect(jsonLd.hasDefinedTerm[0].url).toBe(`${jsonLd.url}#unit-labor-cost`);
    expect(jsonLd.hasDefinedTerm[0].inDefinedTermSet).toBe(jsonLd.url);
  });

  it("별칭이 없으면 빈 배열을 만들지 않는다", () => {
    expect(jsonLd.hasDefinedTerm[0].alternateName).toEqual(["ULC"]);
    expect("alternateName" in jsonLd.hasDefinedTerm[1]).toBe(false);
  });
});

describe("사이트 자체(WebSite)", () => {
  const jsonLd = websiteJsonLd({ name: "Woodsman", description: "거시 지표로 읽는 흐름" });

  it("발행 주체와 언어를 밝히고 절대 URL을 쓴다", () => {
    expect(jsonLd["@type"]).toBe("WebSite");
    expect(jsonLd.inLanguage).toBe("ko-KR");
    expect(jsonLd.publisher.name).toBe("Woodsman");
    expect(jsonLd.url).toMatch(/^https?:\/\//);
    expect(jsonLd.publisher.url).toMatch(/^https?:\/\//);
  });

  it("⚠ 없는 기능을 적지 않는다 — 사이트 검색 화면이 없으므로 SearchAction을 넣지 않는다", () => {
    // 화면에 없는 것을 구조화 데이터에만 넣으면 스팸으로 취급된다(seo.ts 맨 위 규칙).
    expect("potentialAction" in jsonLd).toBe(false);
  });

  it("sameAs가 없으면 빈 배열을 만들지 않는다", () => {
    expect("sameAs" in jsonLd.publisher).toBe(false);
    expect(websiteJsonLd({ name: "a", description: "b", sameAs: [] }).publisher).not.toHaveProperty(
      "sameAs",
    );
  });
});

describe("작성자 — 어느 화면에서 봐도 한 사람이다", () => {
  const profile = profileJsonLd(["https://example.tistory.com"]).mainEntity;
  const article = articleJsonLd({ headline: "글", url: "https://example.com/a", datePublished: "2027-01-02" });

  it("소개·글·홈의 운영자가 같은 @id와 이름을 쓴다", () => {
    const founder = websiteJsonLd({ name: "Woodsman", description: "d" }).publisher.founder;
    for (const p of [article.author, founder]) {
      expect(p["@id"]).toBe(profile["@id"]);
      expect(p.name).toBe(profile.name);
      expect(p.alternateName).toBe("Woodsman");
    }
  });

  it("⚠ 화면에 없는 경력·자격을 구조화 데이터에만 적지 않는다", () => {
    for (const key of ["jobTitle", "worksFor", "alumniOf", "hasCredential"]) expect(key in profile).toBe(false);
  });

  it("없는 날짜는 빈 값으로 넣지 않는다", () => {
    expect("dateModified" in article).toBe(false);
  });
});
