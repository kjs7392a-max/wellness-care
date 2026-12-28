import type { Metadata } from "next";
import GardenV3Studio from "./GardenV3Studio";

export const metadata: Metadata={
  title:"마음정원 V3 · 전문 3D 제작 시험판",
  description:"Blender에서 모델링한 네 공간과 리깅 캐릭터 애니메이션의 독립적인 시험판",
  robots:{index:false,follow:false},
};
export default function Page(){return <GardenV3Studio/>;}
