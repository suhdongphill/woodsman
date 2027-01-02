import { OWNER_REAL_NAME } from "@/lib/site-owner";
import type { Metadata } from "next";
import Link from "next/link";
import { PolicyList, PolicyPage, PolicySection } from "@/components/layout/PolicyPage";
import { formatDate } from "@/lib/format";
import { PRIVACY_EFFECTIVE } from "@/lib/privacy-policy";
import { getSiteBasics, getSitePolicy } from "@/lib/site-settings";

export const metadata: Metadata = {
  alternates: { canonical: "/privacy" },
  title: "개인정보 처리방침",
  description:
    "Woodsman이 회원과 방문자에게서 무엇을 받고, 왜 쓰고, 언제 지우는지 적었습니다.",
};

export default async function PrivacyPage() {
  const [{ contactEmail }, { signupEnabled }] = await Promise.all([getSiteBasics(), getSitePolicy()]);
  return (
    <PolicyPage
      eyebrow="PRIVACY"
      title="개인정보 처리방침"
      description="지금 이 사이트가 무엇을 수집하고 무엇을 수집하지 않는지 그대로 적었습니다."
      effectiveDate={formatDate(PRIVACY_EFFECTIVE)}
    >
      <PolicySection title="1. 회원 정보">
        <p>
          모든 방문자는 로그인 없이 공개된 글을 읽을 수 있습니다.{" "}
          <strong className="text-ink">
            {signupEnabled
              ? "회원가입은 Google 계정으로만 받습니다."
              : "회원가입은 아직 받지 않습니다. 아래는 가입을 열었을 때 받을 정보를 미리 알려 드리는 것입니다."}
          </strong>
        </p>
        <PolicyList
          items={[
            "받는 정보 — Google 계정 식별번호, 메일 주소, 직접 정한 닉네임, 가입·동의한 시각, 운영자가 정한 회원 등급. Google에 등록된 이름과 사진, 비밀번호는 받지 않습니다.",
            "회원이 쓴 질문과 댓글 — 사이트에 공개하고 답하려고 보관합니다. 질문은 운영자가 확인한 뒤 공개됩니다.",
            "쓰는 목적 — 회원 확인과 로그인, 질문·댓글 작성자 표시, 문의 대응. 광고나 홍보 메일에는 쓰지 않습니다.",
            "보관 기간 — 탈퇴할 때까지. 탈퇴하면 바로 지우며, 장애 복구용 백업에서도 30일 안에 사라집니다.",
            "공개되는 정보 — 질문이나 댓글을 쓰면 닉네임이 함께 보입니다. 메일 주소는 공개하지 않습니다.",
            "가입 대상 — 만 14세 이상.",
            "동의하지 않을 권리 — 동의하지 않으면 가입할 수 없지만, 공개된 글은 그대로 읽을 수 있습니다.",
          ]}
        />
      </PolicySection>

      <PolicySection title="2. 운영자 계정에 대하여">
        <p>
          사이트 운영을 위한 관리자 계정이 하나 존재합니다. 이 계정의 비밀번호는{" "}
          <strong className="text-ink">bcrypt 해시로만 저장</strong>되며 평문으로 보관하지
          않습니다. 관리자 로그인 화면은 검색엔진에 노출되지 않습니다.
        </p>
      </PolicySection>

      <PolicySection title="3. 자동으로 수집될 수 있는 정보">
        <p>서비스 제공 과정에서 아래 정보가 자동으로 남을 수 있습니다.</p>
        <PolicyList
          items={[
            "접속 로그(IP 주소, 브라우저 종류, 접속 시각) — 서버·호스팅 사업자가 보안과 장애 대응을 위해 일정 기간 보관합니다.",
            "쿠키 — 로그인 세션 유지를 위해 사용하며, 로그인하지 않은 방문자에게는 세션 쿠키가 발급되지 않습니다. 광고 사업자(Google)의 쿠키는 4항에 따로 적었습니다.",
            "조회수 집계 — 어떤 화면이 몇 번 열렸는지를 (경로, 날짜, 합계)로만 셉니다. IP·브라우저 정보·유입 경로는 저장하지 않고, 방문자를 구분하는 식별자도 만들지 않습니다.",
            "블로그 링크 누름 집계 — 티스토리 블로그로 가는 링크를 몇 번 눌렀는지를 (링크, 누른 화면, 날짜, 합계)로만 셉니다. IP·브라우저 정보는 저장하지 않고, 누가 눌렀는지 알 수 없습니다.",
          ]}
        />
        <p>
          조회수는 개인을 구분하지 않으므로 <strong className="text-ink">방문자 수가 아니라
          조회수</strong>입니다. 같은 탭에서 같은 화면을 새로고침해도 한 번만 세도록 브라우저
          안에만 남는 값(sessionStorage)을 쓰며, 이 값은 서버로 전송되지 않습니다.
        </p>
        <p>
          브라우저 설정에서 쿠키 저장을 거부할 수 있습니다. 콘텐츠 열람에는 아무 영향이 없습니다.
        </p>
      </PolicySection>

      <PolicySection title="4. 광고 및 제3자 도구">
        <p>
          이 사이트는 운영 비용 충당을 위해 <strong className="text-ink">Google AdSense 광고를
          게재합니다.</strong> Google을 비롯한 제3자 광고 사업자는 쿠키를 사용해 이용자가 이 사이트와
          다른 사이트를 방문한 기록을 바탕으로 광고를 게재할 수 있습니다. 이 쿠키는 운영자가 아니라
          해당 사업자가 설정하고 관리하며, 그 사업자의 정책에 따릅니다.
        </p>
        <PolicyList
          items={[
            <>
              Google의 광고 쿠키 사용과 거부 방법은{" "}
              <a
                href="https://policies.google.com/technologies/ads"
                target="_blank"
                rel="noopener noreferrer"
                className="text-gold-400 hover:text-gold-500"
              >
                Google 광고 정책
              </a>
              에서 확인하고,{" "}
              <a
                href="https://myadcenter.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-gold-400 hover:text-gold-500"
              >
                내 광고 센터
              </a>
              에서 맞춤 광고를 끌 수 있습니다.
            </>,
            <>
              Google 외 제3자 광고 사업자의 맞춤 광고 쿠키는{" "}
              <a
                href="https://www.aboutads.info/choices/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-gold-400 hover:text-gold-500"
              >
                aboutads.info
              </a>
              에서 끌 수 있습니다.
            </>,
            "광고는 글을 다 읽은 자리 등 정해진 곳에만 두고, 광고임을 표시합니다.",
            "운영자는 광고 사업자가 수집한 정보에 접근하지 않으며, 방문자를 개인 단위로 식별하지 않습니다.",
          ]}
        />
      </PolicySection>

      <PolicySection title="5. 제3자 제공 및 위탁">
        <p>운영자는 수집한 정보를 제3자에게 판매하거나 제공하지 않습니다. 운영에 아래 회사의 서비스를 씁니다.</p>
        <PolicyList
          items={[
            "Cloudflare, Inc.(미국) — 사이트 운영과 데이터베이스 보관. 회원 정보와 댓글이 이 회사의 서버에 저장됩니다.",
            "Google LLC(미국) — 회원 로그인 확인. 로그인할 때 Google 화면으로 이동하며, 그 화면에는 Google의 방침이 적용됩니다.",
          ]}
        />
      </PolicySection>

      <PolicySection title="6. 이용자의 권리">
        <p>
          회원은 로그인한 뒤{" "}
          <Link href="/me" className="text-gold-400 hover:text-gold-500">
            내 정보
          </Link>
          에서 본인 정보를 확인하고, 닉네임을 바꾸고, 바로 탈퇴할 수 있습니다. 내 질문은 그 질문 화면에서 직접 지울 수 있습니다. 탈퇴해도 작성한 질문과 댓글은 남고 작성자는
          「탈퇴한 회원」으로 바뀝니다. 댓글 삭제나 그 밖의 열람·정정·삭제·처리 정지는 아래 연락처로 요청하시면 지체
          없이 조치하겠습니다.
        </p>
      </PolicySection>

      <PolicySection title="7. 개인정보 보호 책임자">
        <PolicyList
          items={[
            `책임자 · ${OWNER_REAL_NAME} (Woodsman 운영자)`,
            <>
              연락처 · <span className="text-gold-400">{contactEmail}</span>
            </>,
          ]}
        />
        <p className="text-[12.5px] text-gray-500">
          이 방침이 변경될 경우 시행일을 갱신해 이 페이지에 공지합니다.
          <br />
          최근 개정 · 2027년 1월 2일: 회원 정보(Google 가입)의 수집 항목·목적·보관 기간·탈퇴 방법과 이용하는 회사를 적었습니다.
          <br />
          이전 개정 · 2026년 12월 26일: 블로그 링크 누름 집계(쿠키·IP를 저장하지 않는 날짜별 합계) 항목을 추가.
          <br />
          이전 개정 · 2026년 10월 31일: 광고 항목을 「게재할 수 있습니다」에서 「게재합니다」로 고치고, 제3자 광고 쿠키와 거부 방법을 보탰습니다.
          <br />
          이전 개정 · 2026년 8월 6일: 조회수 집계(쿠키·IP를 저장하지 않는 날짜별 합계) 항목을 추가.
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
