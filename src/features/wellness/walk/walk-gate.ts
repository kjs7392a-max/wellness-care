/**
 * 마음 산책을 어디서 열지 — 한 곳에서 정한다(2026-12-12 사용자 "마음쉼터에 만들어서 넣어").
 * - WALK_RELEASED = false: 운영(실제 앱)에선 /walk 404 · 마음 쉼터 카드도 숨김. 시험판(프리뷰)·내 컴퓨터에서만 보인다.
 * - 운영에 열 때(사용자 승인 뒤) 이 값만 true 로 — 페이지와 카드가 함께 열린다.
 */
export const WALK_RELEASED = false;
/** 실제 앱 주소 */
export const PRODUCTION_HOSTS = ["wellness-care-zeta.vercel.app"] as const;

/** 브라우저에서: 이 주소에서 마음 산책을 보여 줄지 */
export function walkOpenHere(env: string | undefined = process.env.NEXT_PUBLIC_VERCEL_ENV, host: string = typeof window === "undefined" ? "" : window.location.hostname): boolean {
  if (WALK_RELEASED) return true;
  if (env === "production") return false;
  if ((PRODUCTION_HOSTS as readonly string[]).includes(host)) return false;
  return !!host; // 서버 그리기 땐 숨겨 두고 브라우저에서 정한다
}
