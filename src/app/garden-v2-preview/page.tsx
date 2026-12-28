import type { Metadata } from "next";
import GardenV2PreviewEntry from "./GardenV2PreviewEntry";

export const metadata: Metadata = { title: "마음정원 · 마을 V2 시험판", robots: { index: false, follow: false } };
export default function Page() { return <GardenV2PreviewEntry />; }
