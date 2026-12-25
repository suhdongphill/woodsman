/**
 * 사용량 누적 문장(순수 문자열) — 같은 달이면 더하고, 달이 바뀌었으면 새로 센다.
 * 바인딩 순서: 달, 토큰, 토큰, 달, 시각. ⚠ 표 이름은 아래 두 개뿐이다(폼 값이 들어오지 않는다).
 */
export const ADD_USAGE_SQL = (table: "AiProvider" | "AiConfig"): string =>
  `UPDATE ${table}
      SET tokensUsedThisMonth = CASE WHEN usageMonth = ? THEN tokensUsedThisMonth + ? ELSE ? END,
          usageMonth = ?, updatedAt = ?`;
