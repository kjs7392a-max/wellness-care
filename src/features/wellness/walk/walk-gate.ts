/**
 * 마음 산책을 어디서 열지 — 한 곳에서 정한다(2026-12-12 사용자 "마음쉼터에 만들어서 넣어").
 * - WALK_RELEASED = true(2026-12-12 사용자 "마음쉼터에서 오늘 한 걸 새로운 메뉴로 해서 추가해"): 실제 앱 마음 쉼터(마을 아래 메뉴·목록 카드)에서 열린다.
 *   false 로 바꾸면 실제 앱(운영 표시·실제 주소)에선 메뉴가 숨고 시험판·내 컴퓨터에서만 보인다.
 * - 따로 떨어진 /walk 주소는 운영에서 늘 404(page.tsx) — 입구는 마음 쉼터 하나.
 */
export const WALK_RELEASED = true;
/** 실제 앱 주소 */
export const PRODUCTION_HOSTS = ["wellness-care-zeta.vercel.app"] as const;

/** 브라우저에서: 이 주소에서 마음 산책을 보여 줄지 */
export function walkOpenHere(env: string | undefined = process.env.NEXT_PUBLIC_VERCEL_ENV, host: string = typeof window === "undefined" ? "" : window.location.hostname): boolean {
  if (WALK_RELEASED) return true;
  if (env === "production") return false;
  if ((PRODUCTION_HOSTS as readonly string[]).includes(host)) return false;
  return !!host; // 서버 그리기 땐 숨겨 두고 브라우저에서 정한다
}
