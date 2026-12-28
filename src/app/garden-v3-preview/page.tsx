import type { Metadata } from "next";
import GardenOriginalNPC from "@/features/village/GardenOriginalNPC";

export const metadata:Metadata={
 title:"마음정원 · NPC 마을",
 description:"가상 주민들이 산책하는 기존 마음정원 마을",
 robots:{index:false,follow:false}
};
export default function Page(){return <GardenOriginalNPC/>;}
