/**
 * 콘텐츠(Post)의 DB 접근.
 *
 * ## 왜 이걸 만들었나
 * 투자일지·대표 포트폴리오에서 두 번 겪은 것과 **같은 사고**가 여기 남아 있었다.
 * `/admin/posts`가 `lib/mock.ts`를 읽고 있어서 "새 글" 버튼이 아무 데도 연결돼 있지 않았다.
 * 글을 쓸 수 없으면 이 사이트는 굴러가지 않는다(1순위 목적이 블로그 유입인데,
 * 그 통로가 목업이었다).
 *
 * ⚠ `bodyHtml`은 **원본(`body`)에서 만든 결과**다. 저장할 때만 채운다(actions.ts).
 *    여기로 직접 HTML을 넣는 경로를 만들지 않는다 — 정화를 건너뛴 HTML이 화면에 꽂힌다.
 */
import { execute, queryAll, queryOne, toBool, type D1, type D1Statement } from "@/lib/d1";
import type { Post, PostSection, PostSource, PostType } from "@/lib/types";

function dayOf(value: string | null): string | undefined {
  return value ? String(value).slice(0, 10) : undefined;
}

type PostRow = {
  id: string;
  slug: string;
  type: string;
  category: string | null;
  title: string;
  excerpt: string | null;
  body: string | null;
  format: string;
  bodyHtml: string | null;
  section: string;
  thumbnailUrl: string | null;
  source: string;
  externalUrl: string | null;
  ticker: string | null;
  tags: string | null;
  commentsEnabled: number;
  published: number;
  viewCount: number;
  publishedAt: string | null;
  updatedAt: string;
};

function toPost(row: PostRow): Post {
  return {
    id: row.id,
    slug: row.slug,
    type: row.type as PostType,
    category: row.category ?? undefined,
    title: row.title,
    excerpt: row.excerpt ?? undefined,
    body: row.body ?? undefined,
    format: row.format === "HTML" ? "HTML" : "MARKDOWN",
    bodyHtml: row.bodyHtml ?? undefined,
    section: row.section as PostSection,
    thumbnailUrl: row.thumbnailUrl ?? undefined,
    source: row.source as PostSource,
    externalUrl: row.externalUrl ?? undefined,
    ticker: row.ticker ?? undefined,
    tags: row.tags ?? undefined,
    commentsEnabled: toBool(row.commentsEnabled),
    published: toBool(row.published),
    viewCount: row.viewCount,
    publishedAt: dayOf(row.publishedAt),
    updatedAt: row.updatedAt,
    commentCount: 0,
  };
}

const COLUMNS = `id, slug, type, category, title, excerpt, body, format, bodyHtml, section,
       thumbnailUrl, source, externalUrl, ticker, tags, commentsEnabled, published,
       viewCount, publishedAt, updatedAt`;

/**
 * ⚠ 회원 질문(type='QUESTION')은 같은 표에 있지만 **글이 아니다.** 여기 조회가 하나라도 이 조건을 빠뜨리면
 *   승인 전 질문이 홈·RSS·사이트맵으로 샌다(`lib/questions.test.ts`가 지킨다). 질문은 features/questions가 읽는다.
 */
const NOT_QUESTION = `type <> 'QUESTION'`;

/** 공개 목록 — 발행된 것만, 최신순. */
export async function loadPublishedPosts(limit = 50): Promise<Post[]> {
  const rows = await queryAll<PostRow>(
    `SELECT ${COLUMNS} FROM Post WHERE ${NOT_QUESTION} AND published = 1
      ORDER BY COALESCE(publishedAt, updatedAt) DESC LIMIT ?`,
    [limit],
  );
  return rows.map(toPost);
}

/**
 * 섹션 프레임용 — 그 섹션에 발행된 글만.
 *
 * 발행할 때마다 해당 섹션에 한 편씩 쌓인다. 화면은 이 목록을 그대로 이어 붙인다.
 */
export async function loadSectionPosts(section: PostSection, limit = 10): Promise<Post[]> {
  const rows = await queryAll<PostRow>(
    `SELECT ${COLUMNS} FROM Post WHERE ${NOT_QUESTION} AND published = 1 AND section = ?
      ORDER BY COALESCE(publishedAt, updatedAt) DESC LIMIT ?`,
    [section, limit],
  );
  return rows.map(toPost);
}

/** 관리자 목록 — 미발행 포함. */
export async function loadAllPosts(limit = 200): Promise<Post[]> {
  const rows = await queryAll<PostRow>(
    `SELECT ${COLUMNS} FROM Post WHERE ${NOT_QUESTION} ORDER BY updatedAt DESC LIMIT ?`,
    [limit],
  );
  return rows.map(toPost);
}

export async function findPost(id: string): Promise<Post | null> {
  const row = await queryOne<PostRow>(`SELECT ${COLUMNS} FROM Post WHERE ${NOT_QUESTION} AND id = ?`, [id]);
  return row ? toPost(row) : null;
}

export async function findPostBySlug(slug: string): Promise<Post | null> {
  const row = await queryOne<PostRow>(`SELECT ${COLUMNS} FROM Post WHERE ${NOT_QUESTION} AND slug = ?`, [slug]);
  return row ? toPost(row) : null;
}

/**
 * 주소 충돌 검사 — `base`와 `base-2`류를 **한 번에** 모아 온다.
 *
 * ⚠ 전에는 "쓰이고 있나(true/false)"만 물었고, 겹치면 **저장을 거절**했다. 그러면 쓰던 사람이
 *    주소를 손으로 고쳐야 했다. 지금은 비켜 갈 자리를 찾아야 하므로 **목록**이 필요하다.
 *    (`base`는 검증을 통과한 `[a-z0-9-]`뿐이라 LIKE 와일드카드가 섞일 수 없다.)
 */
export async function takenSlugs(base: string, exceptId?: string): Promise<string[]> {
  const rows = await queryAll<{ slug: string }>(
    `SELECT slug FROM Post WHERE (slug = ? OR slug LIKE ?) AND id <> ?`,
    // 고치는 글 자신은 뺀다. id는 비어 있을 수 없어 <> "" 는 "전부"와 같다.
    [base, `${base}-%`, exceptId ?? ""],
  );
  return rows.map((row) => row.slug);
}

export type PostInput = {
  slug: string;
  type: PostType;
  section: PostSection;
  category?: string;
  title: string;
  excerpt?: string;
  body?: string;
  format: "MARKDOWN" | "HTML";
  /** ⚠ 저장 직전에 만들어 넘긴 결과 HTML(정화 완료) */
  bodyHtml?: string;
  source: PostSource;
  externalUrl?: string;
  ticker?: string;
  tags?: string;
  commentsEnabled: boolean;
  published: boolean;
};

export async function savePost(input: PostInput, id?: string): Promise<string> {
  const now = new Date().toISOString();
  const values = [
    input.slug,
    input.type,
    input.section,
    input.category ?? null,
    input.title,
    input.excerpt ?? null,
    input.body ?? null,
    input.format,
    input.bodyHtml ?? null,
    input.source,
    input.externalUrl ?? null,
    input.ticker ?? null,
    input.tags ?? null,
    input.commentsEnabled ? 1 : 0,
    input.published ? 1 : 0,
    now,
  ];

  if (id) {
    await execute(
      `UPDATE Post SET slug = ?, type = ?, section = ?, category = ?, title = ?, excerpt = ?,
              body = ?, format = ?, bodyHtml = ?, source = ?, externalUrl = ?, ticker = ?,
              tags = ?, commentsEnabled = ?, published = ?, updatedAt = ?,
              publishedAt = CASE WHEN ? = 1 AND publishedAt IS NULL THEN ? ELSE publishedAt END
         WHERE id = ?`,
      [...values, input.published ? 1 : 0, now, id],
    );
    return id;
  }

  const newId = `po_${now}_${Math.floor(performance.now())}`;
  await execute(
    `INSERT INTO Post
       (id, slug, type, section, category, title, excerpt, body, format, bodyHtml, source,
        externalUrl, ticker, tags, commentsEnabled, published, updatedAt, publishedAt, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [newId, ...values, input.published ? now : null, now],
  );
  return newId;
}

/**
 * 글 조회수 +1 **문장을 만들어 준다**(실행하지 않는다).
 *
 * 조회 집계와 **한 batch로 묶어 보내려고** 문장만 돌려준다 — 가장 자주 불리는 경로라
 * 왕복 한 번이 그대로 지연이 된다. ⚠ `Post` 테이블에 닿는 SQL은 이 파일에만 둔다.
 */
export function incrementPostViewCount(db: D1, slug: string): D1Statement {
  return db
    .prepare(`UPDATE Post SET viewCount = viewCount + 1 WHERE slug = ? AND published = 1`)
    .bind(slug);
}

/** 발행·작성중 개수. ⚠ 개수를 세려고 글 목록을 통째로 읽지 않는다(본문까지 딸려 온다). */
export async function countPostsByStatus(): Promise<{ published: number; draft: number }> {
  const row = await queryOne<{ total: number; published: number }>(
    `SELECT COUNT(*) AS total, COALESCE(SUM(published), 0) AS published FROM Post WHERE ${NOT_QUESTION}`,
  );
  const total = row?.total ?? 0;
  const published = row?.published ?? 0;
  return { published, draft: total - published };
}

/** 관리자 대시보드가 "최근 글"에 쓰는 제목 한 줄. 본문은 읽지 않는다. */
export async function loadLatestPostTitle(): Promise<string | null> {
  const row = await queryOne<{ title: string }>(
    `SELECT title FROM Post WHERE ${NOT_QUESTION} ORDER BY updatedAt DESC LIMIT 1`,
  );
  return row?.title ?? null;
}

export async function deletePost(id: string): Promise<void> {
  await execute(`DELETE FROM Post WHERE id = ?`, [id]);
}
