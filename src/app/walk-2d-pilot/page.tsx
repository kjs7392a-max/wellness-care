import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Walk2DPilotEntry from "./Walk2DPilotEntry";

// 독립 시험 전용: main 운영 배포와 기존 마음 산책에는 접근 경로를 만들지 않는다.
// 대화 API는 시험 환경의 기존 안전 게이트를 그대로 사용한다.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "마음 산책 · 2.5D 캐릭터 시험", robots: { index:false, follow:false } };

export default function Walk2DPilotPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <Walk2DPilotEntry />;
}
