"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
const Village = dynamic(() => import("@/features/village/Village"), {
 ssr: false,
 loading: () => <div style={{position:"fixed",inset:0,background:"#e7eddf",display:"grid",placeItems:"center"}}>마음정원 마을을 준비하고 있습니다…</div>
});
export default function GardenV2PreviewEntry() {
 const [open,setOpen] = useState(true);
 return open
 ? <div style={{position:"fixed",inset:0,zIndex:1000}}><Village pilotVillage onClose={()=>setOpen(false)} onList={()=>setOpen(false)}/><div style={{position:"absolute",top:76,left:18,pointerEvents:"none",fontSize:11,color:"#283e32",background:"rgba(255,255,255,.88)",borderRadius:10,padding:"8px 10px"}}>시험판 · 걷는 주민 8명과 쉬는 주민 3명은 실제 이용자가 아닌 NPC입니다.</div></div>
 : <main style={{padding:36}}><h1>마음정원 마을 시험판</h1><button onClick={()=>setOpen(true)}>다시 입장하기</button></main>;
}
