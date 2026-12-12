"use client";
import dynamic from "next/dynamic";

// three.js 장면은 브라우저에서만
const WalkProto = dynamic(() => import("@/features/wellness/walk/WalkProto"), { ssr: false });

export default function WalkEntry() {
  return <WalkProto />;
}
