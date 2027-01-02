/**
 * 메일 보내기 — Cloudflare Email Service 바인딩(`env.EMAIL`) 한 곳.
 *
 * ⚠ 실패는 삼키지 않고 던진다. 로그에는 받는 주소와 본문을 남기지 않는다(본문에 로그인 코드가 있다).
 * 로컬(`next dev`)에서는 실제로 보내지 않고 터미널에 본문 파일 경로가 찍힌다.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** ⚠ wrangler.jsonc의 allowed_sender_addresses와 같아야 한다(two-factor.test.ts가 대조한다). */
export const MAIL_FROM = "login@portfolio-solutions.net";

type MailBinding = {
  send: (m: { from: { email: string; name: string }; to: string; subject: string; text: string }) => Promise<unknown>;
};

export async function sendMail(input: { to: string; subject: string; text: string }): Promise<void> {
  const { env } = await getCloudflareContext({ async: true });
  const binding = (env as unknown as Record<string, unknown>).EMAIL as MailBinding | undefined;
  if (typeof binding?.send !== "function") {
    throw new Error("메일 바인딩(env.EMAIL)이 없습니다. wrangler.jsonc의 send_email을 확인하세요.");
  }
  try {
    await binding.send({ from: { email: MAIL_FROM, name: "Woodsman" }, ...input });
  } catch (error) {
    console.error("[mail] 보내기 실패", { code: (error as { code?: unknown })?.code ?? "(코드 없음)" });
    throw error;
  }
}
