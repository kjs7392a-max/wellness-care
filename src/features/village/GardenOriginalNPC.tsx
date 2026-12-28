"use client";
import dynamic from "next/dynamic";

const OriginalVillage = dynamic(()=>import("@/features/village/Village"),{
  ssr:false,
  loading:()=> <main style={{position:"fixed",inset:0,display:"grid",placeItems:"center",background:"#e3eadf",color:"#375c49",fontFamily:"Pretendard,sans-serif"}}>정원과 산책하는 주민을 불러오고 있습니다…</main>
});

/**
 * The explicitly selected experience is the original V2 NPC village, NOT the
 * separately implemented Blender V3 gallery. Reuse exactly one scene in both
 * the installed mobile app and the browser preview so they cannot diverge.
 */
export default function GardenOriginalNPC({onClose}:{onClose?:()=>void}){
 const close=onClose??(()=>window.location.assign("/"));
 return <main style={{position:"fixed",inset:0,zIndex:1100,overflow:"hidden"}}>
   <OriginalVillage pilotVillage onClose={close} onList={close}/>
   <div style={{position:"absolute",left:12,top:82,zIndex:15,background:"rgba(250,250,241,.95)",color:"#355e46",padding:"6px 10px",borderRadius:9,fontSize:11,pointerEvents:"none"}}>
     마음정원 V2 · 산책하는 주민 8명 · 쉬는 주민 3명
   </div>
 </main>;
}
