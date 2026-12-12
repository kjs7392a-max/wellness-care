import type { Metadata } from "next";
import { notFound } from "next/navigation";
import WalkEntry from "./WalkEntry";
import { WALK_RELEASED } from "@/features/wellness/walk/walk-gate";

/**
 * 마음 산책 0단계 그레이박스(2026-12-12) — 프리뷰에서만 열린다.
 * 🚫 운영(VERCEL_ENV=production)에선 404 — 로그인 없이 대화 API 를 부르는 시험판이라 운영에 열지 않는다.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "마음 산책 · 시험판", robots: { index: false, follow: false } };

export default function WalkPage() {
  if (!WALK_RELEASED && process.env.VERCEL_ENV === "production") notFound();
  return <WalkEntry />;
}
