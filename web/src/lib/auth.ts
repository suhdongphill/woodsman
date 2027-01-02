/**
 * Auth.js 완전판 (Node 런타임 전용).
 *
 * Credentials는 bcrypt 대조가 필요해 Edge에서 돌 수 없다. 미들웨어는 이 파일이 아니라
 * `auth.config.ts`를 쓴다(그쪽이 Edge 안전판).
 *
 * 세션 전략은 JWT다. Credentials 프로바이더는 DB 세션을 지원하지 않으며,
 * JWT여야 미들웨어가 DB 왕복 없이 role을 읽을 수 있다.
 *
 * ⚠ **어댑터를 붙이지 않는다.** 어댑터는 소셜 로그인 계정 연결(Account/User 생성)에만
 *    필요한데, 지금은 소셜을 켜 두지 않았다. Prisma 어댑터는 런타임 Prisma를 요구하고
 *    Prisma는 Workers에서 동작하지 않아 걷어냈다(src/lib/d1.ts 주석 참고).
 *    소셜을 열 때는 `@auth/d1-adapter`를 붙이면 된다 — 스키마는 이미 Account/Session을 갖고 있다.
 */
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { consumeChallenge, findChallengeUserId, issueChallenge } from "@/features/auth/challenge";
import { clearLoginAttempt, findUserByEmail, findUserById, type AuthUserRow } from "@/features/auth/repository";
import { loginSchema } from "@/features/auth/schema";
import { countFailure, isLocked, verifyPassword } from "@/features/auth/verify";
import { cookies } from "next/headers";
import { createMember, findLinkedUser } from "@/features/members/repository";
import { normalizeRole } from "./access";
import { PRIVACY_EFFECTIVE } from "./privacy-policy";
import { getSitePolicy } from "./site-settings";
import { decideSocialLogin, SIGNUP_COOKIE, unpackSignup } from "./social-login";
import { emailField, nicknameField } from "@/features/auth/schema";

/**
 * 비밀번호는 맞았고 메일 코드가 남았다. 로그인은 **아직 안 된 상태**다.
 * ⚠ `code`는 주소창에 실릴 수 있어 고정 문구만 둔다. 챌린지 id는 서버 액션만 읽는다.
 */
export class TwoFactorRequired extends CredentialsSignin {
  code = "2fa";
  constructor(readonly challengeId: string) {
    super();
  }
}

/** 코드 메일을 보내지 못했다. ⚠ 이때 2단계를 건너뛰지 않는다. */
export class TwoFactorMailFailed extends CredentialsSignin {
  code = "2fa-mail";
}

function toSessionUser(user: AuthUserRow) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    role: user.role,
    sessionEpoch: user.sessionEpoch,
  };
}

/** 2단계: 메일 코드. 코드를 틀려도 비밀번호를 틀린 것과 같은 시도 제한에 걸린다. */
async function authorizeWithCode(challengeId: string, code: string) {
  const userId = await findChallengeUserId(challengeId, "login");
  const user = userId ? await findUserById(userId) : null;
  if (!user || (await isLocked(user.email))) return null;
  if (!(await consumeChallenge({ id: challengeId, userId: user.id, purpose: "login", code }))) {
    await countFailure(user.email);
    return null;
  }
  await clearLoginAttempt(user.email);
  return toSessionUser(user);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    /** 구글에서 돌아온 뒤. 새 사람이면 여기서 회원을 만든다. 판단은 `lib/social-login.ts`. */
    async signIn({ account, profile }) {
      if (!account || account.provider === "credentials") return true;
      const linked = await findLinkedUser(account.provider, account.providerAccountId);
      const email = emailField.safeParse(profile?.email);
      const jar = await cookies();
      const nickname = nicknameField.safeParse(unpackSignup(jar.get(SIGNUP_COOKIE)?.value));
      const decision = decideSocialLogin({
        linkedRole: linked ? normalizeRole(linked.role) : null,
        emailVerified: profile?.email_verified === true && email.success,
        emailTaken: !linked && email.success && (await findUserByEmail(email.data)) !== null,
        signupEnabled: (await getSitePolicy()).signupEnabled,
        nickname: nickname.success ? nickname.data : null,
      });
      if (decision.kind === "reject") return decision.to;
      if (decision.kind === "create" && email.success) {
        await createMember({
          provider: account.provider,
          providerAccountId: account.providerAccountId,
          email: email.data,
          nickname: decision.nickname,
          agreedPolicy: PRIVACY_EFFECTIVE,
        });
        jar.delete(SIGNUP_COOKIE);
      }
      return true;
    },
    /** 구글이 준 값 대신 우리 계정의 id·권한을 토큰에 담는다. */
    async jwt(params) {
      const { account, token } = params;
      if (!account || account.provider === "credentials") return authConfig.callbacks.jwt(params);
      const row = await findLinkedUser(account.provider, account.providerAccountId);
      if (!row) throw new Error("구글 로그인 뒤 회원 행을 찾지 못했다");
      return {
        ...token,
        sub: row.id,
        uid: row.id,
        role: normalizeRole(row.role),
        epoch: row.sessionEpoch,
        name: row.name,
        email: row.email,
        picture: null,
      };
    },
  },
  providers: [
    ...authConfig.providers,
    Credentials({
      name: "이메일",
      credentials: {
        email: { label: "이메일", type: "email" },
        password: { label: "비밀번호", type: "password" },
        challengeId: {},
        code: {},
      },
      /**
       * ⚠ 2단계 판단은 **여기서** 한다. 서버 액션에서만 막으면 `/api/auth/callback/credentials`에
       *    비밀번호만 바로 보내 2단계를 건너뛸 수 있다.
       * 실패 사유(없는 계정 / 틀린 비밀번호 / 소셜 전용 계정)는 구분해 알려주지 않는다.
       * 계정 존재 여부가 새어나가면 이메일 수집에 쓰인다.
       */
      async authorize(raw) {
        if (typeof raw.challengeId === "string") {
          return authorizeWithCode(raw.challengeId, String(raw.code ?? ""));
        }

        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const user = await verifyPassword(parsed.data.email, parsed.data.password);
        if (!user) return null;

        if (user.twoFactorEmail) {
          let challengeId: string;
          try {
            challengeId = await issueChallenge({ userId: user.id, purpose: "login", target: user.twoFactorEmail });
          } catch (error) {
            console.error("[auth] 로그인 코드를 보내지 못했다", error);
            throw new TwoFactorMailFailed();
          }
          throw new TwoFactorRequired(challengeId);
        }

        await clearLoginAttempt(user.email);
        return toSessionUser(user);
      },
    }),
  ],
});
