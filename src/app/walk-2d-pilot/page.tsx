import type { Metadata } from "next";
import Walk2DPilotEntry from "./Walk2DPilotEntry";

/**
 * 시험판 전용 URL. 기존 마음 산책 화면, 메뉴, 채팅, 운영 데이터는 변경하지 않는다.
 * 정식 기능으로 전환하기 전에는 여기에서만 2.5D 캐릭터를 비교할 수 있다.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "마음 산책 · 2.5D 캐릭터 시험", robots: { index: false, follow: false } };

export default function Walk2DPilotPage() {
  return <Walk2DPilotEntry />;
}
