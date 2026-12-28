"use client";

import dynamic from "next/dynamic";

const WalkProto = dynamic(() => import("@/features/wellness/walk/WalkProto"), {
  ssr: false,
  loading: () => <div style={{position:"fixed",inset:0,display:"grid",placeItems:"center",background:"#e4ece6",color:"#3f5a4c"}}>기존 마음 산책 화면 준비 중…</div>
});

export default function Walk2DPilotEntry() {
  return <WalkProto initialMe="sol" characterScale={0.7} fastConsult />;
}
