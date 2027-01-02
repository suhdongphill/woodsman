import { TextField } from "@/components/ui/Input";

/** 메일로 받은 6자리 코드 칸. 로그인과 보안 설정이 같이 쓴다. */
export function CodeField() {
  return (
    <TextField
      id="code"
      label="메일로 받은 코드 6자리"
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={12}
      placeholder="123456"
      hint="10분 안에 입력하세요. 안 보이면 스팸함도 확인하세요."
      autoFocus
      required
    />
  );
}
