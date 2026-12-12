'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {PATHS,SAVE_KEY,readReward,type Trail,type Stop} from './journey';
import type {JourneyScene} from './scene';
import s from './pilgrimage.module.css';
function Shell({size=24}:{size?:number}){return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 26C12 24 3 20 4 12 5 4 12 3 16 8 20 3 27 4 28 12 29 20 20 24 16 26Z" stroke="currentColor" strokeWidth="1.5"/><path d="m16 25-7-14m7 14-3-17m3 17 3-17m-3 17 7-14" stroke="currentColor" strokeWidth="1.2"/><path d="M12 27h8" stroke="currentColor" strokeWidth="2"/></svg>}
export default function Pilgrimage(){
 const canvas=useRef<HTMLCanvasElement>(null),stage=useRef<JourneyScene|null>(null),rewardRef=useRef({scarf:false,equipped:false});
 const [ready,setReady]=useState(false),[error,setError]=useState(false),[progress,setProgress]=useState(0),[walking,setWalking]=useState(false),[stop,setStop]=useState<Stop|null>(null),[trail,setTrail]=useState<Trail>('forest'),[map,setMap]=useState(false),[wardrobe,setWardrobe]=useState(false),[reward,setReward]=useState({scarf:false,equipped:false}),[started,setStarted]=useState(false);
 const save=(value:{scarf:boolean;equipped:boolean})=>{rewardRef.current=value;setReward(value);try{localStorage.setItem(SAVE_KEY,JSON.stringify(value))}catch{/* An optional cosmetic reward never blocks the walk. */}};
 useEffect(()=>{
  let disposed=false;
  try{const saved=readReward(localStorage.getItem(SAVE_KEY));rewardRef.current=saved;setReward(saved)}catch{}
  import('./scene').then(({createJourney})=>{
   if(disposed||!canvas.current)return;
   try{const instance=createJourney(canvas.current,(p,w)=>{setProgress(p);setWalking(w);if(p>0)setStarted(true)},point=>{setStop(point);if(point==='finish'){const value={scarf:true,equipped:rewardRef.current.equipped};rewardRef.current=value;setReward(value);try{localStorage.setItem(SAVE_KEY,JSON.stringify(value))}catch{}}},()=>setError(true));stage.current=instance;instance.equip(rewardRef.current.equipped);setReady(true)}catch{setError(true)}
  }).catch(()=>{if(!disposed)setError(true)});
  return()=>{disposed=true;stage.current?.dispose();stage.current=null};
 },[]);
 const toggleWalk=()=>{if(!ready||stop||wardrobe)return;setStarted(true);stage.current?.walk(!walking);setWalking(!walking)};
 const choose=(value:Trail)=>{setTrail(value);setStop(null);stage.current?.choose(value);setWalking(true)};
 const resume=()=>{setStop(null);stage.current?.resume();setWalking(progress<1)};
 const equip=()=>{if(!reward.scarf)return;const value={...reward,equipped:!reward.equipped};save(value);stage.current?.equip(value.equipped)};
 const reset=()=>{setWardrobe(false);setStop(null);setTrail('forest');setStarted(false);stage.current?.reset()};
 const current=progress<.22?'출발 마을':progress<.59?(trail==='forest'?'참나무 숲길':'돌담 마을길'):progress<1?'마을로 향하는 길':'도착 마을';
 const mapLine=(value:Trail)=>PATHS[value].map(([x,z])=>`${100+x*2},${32+(8-z)*1.5}`).join(' ');
 const idx=Math.min(PATHS[trail].length-1,Math.floor(progress*(PATHS[trail].length-1))),loc=PATHS[trail][idx];
 return <main className={s.world}>
  <canvas ref={canvas} className={s.canvas} aria-label="산티아고 순례길에서 영감을 받은 3D 체험 맵. 돌담 마을에서 출발해 숲길과 쉼터를 지나 작은 예배당에 도착합니다."/>
  <div className={s.vignette}/>
  <header className={s.header}>
   <Link href="/" className={s.back} aria-label="웰니스 홈으로">←</Link>
   <div className={s.brand}><Shell size={26}/><div><b>CAMINO</b><span>나에게로 걷는 길</span></div></div>
   <div className={s.tools}><button onClick={()=>setMap(!map)} aria-expanded={map} aria-label="여정 지도 보기">지도</button><button onClick={()=>{stage.current?.walk(false);setWalking(false);setWardrobe(!wardrobe)}} aria-expanded={wardrobe}>내 배낭{reward.scarf&&<i/>}</button></div>
  </header>
  <div className={s.location}><span className={s.dot}/><span>첫 번째 여정</span><span className={s.divider}>/</span><strong>{current}</strong></div>
  <aside className={s.caption}><span>THE FIRST STEP</span><h1>조금 가벼워지는 길.</h1><p>{started?'서두르지 않아도 괜찮아요. 나의 속도로 걸어요.':'오늘은 어디까지 갈지보다, 첫걸음에 마음을 두어요.'}</p></aside>
  {!ready&&!error&&<div className={s.loading} role="status"><Shell size={38}/><p>당신의 길을 준비하고 있어요.</p></div>}
  {error&&<section className={s.dialog} role="alert"><h2>3D 공간을 열지 못했어요.</h2><p>브라우저의 그래픽 가속 지원을 확인한 뒤 다시 시도해 주세요.</p><button className={s.primary} onClick={()=>window.location.reload()}>다시 열기</button><Link href="/">웰니스 홈으로</Link></section>}
  {map&&<aside className={s.map} aria-label="전체 여정 지도"><div className={s.panelHead}><b>오늘의 작은 순례</b><button onClick={()=>setMap(false)} aria-label="지도 닫기">×</button></div><svg viewBox="0 0 220 300" role="img" aria-label={`여정 ${Math.round(progress*100)}% 진행`}><path d="M0 40Q70 90 20 150T25 300M170 0Q130 80 210 180T180 300" fill="none" stroke="#a5b49c" strokeWidth="32" opacity=".35"/><polyline points={mapLine('forest')} fill="none" stroke="#d8c7a1" strokeWidth="5"/><polyline points={mapLine('village')} fill="none" stroke="#d8c7a1" strokeWidth="5"/><circle cx="100" cy="32" r="5" fill="#456957"/><circle cx="84" cy="170" r="5" fill="#456957"/><circle cx="100" cy="274" r="5" fill="#b98358"/><circle cx={100+loc[0]*2} cy={32+(8-loc[1])*1.5} r="7" fill="#e6bd67" stroke="#fff" strokeWidth="3"/><text x="115" y="37">출발 마을</text><text x="100" y="172">쉼터</text><text x="115" y="278">도착 마을</text></svg><p>숲길 또는 마을길을 선택할 수 있어요.</p></aside>}
  {wardrobe&&<aside className={s.bag} role="dialog" aria-label="내 배낭"><div className={s.panelHead}><b>여정이 남긴 선물</b><button onClick={()=>setWardrobe(false)} aria-label="배낭 닫기">×</button></div><div className={s.scarf}>〰</div><h2>첫걸음 스카프</h2><p>{reward.scarf?'첫 번째 길의 끝에서 만난 선물이에요. 캐릭터에 착용해 보세요.':'작은 마을에 도착하면 받을 수 있어요.'}</p><button className={s.primary} disabled={!reward.scarf} onClick={equip}>{!reward.scarf?'도착 후 획득':reward.equipped?'스카프 벗기':'캐릭터에 착용'}</button><small>이 기기에 저장되는 체험용 꾸미기 보상입니다.</small>{progress>=1&&<button className={s.textButton} onClick={reset}>다른 길로 다시 걷기</button>}</aside>}
  {stop==='fork'&&<section className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="fork-title"><span className={s.eyebrow}>A LITTLE CHOICE</span><h2 id="fork-title">오늘, 어떤 길이 좋을까요?</h2><p>어느 길을 골라도 같은 마을에 닿아요.</p><div className={s.choices}><button onClick={()=>choose('forest')}><span>♧</span><b>조용한 숲길</b><small>나무 사이로 혼자 걷기</small></button><button onClick={()=>choose('village')}><span>⌂</span><b>따뜻한 마을길</b><small>돌담과 집들을 지나가기</small></button></div></section>}
  {stop==='rest'&&<section className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="rest-title"><span className={s.eyebrow}>A MOMENT FOR YOU</span><Shell size={38}/><h2 id="rest-title">잠깐, 배낭을 내려놓아요.</h2><p className={s.question}>“지금 이 길에 내려놓고 싶은<br/>생각 하나가 있나요?”</p><p>답을 적지 않아도 괜찮아요.<br/>마음속으로 떠올리고 천천히 다시 걸어요.</p><button className={s.primary} onClick={resume}>나의 속도로 다시 걷기 →</button></section>}
  {stop==='finish'&&<section className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="finish-title"><span className={s.eyebrow}>BUEN CAMINO</span><div className={s.stamp}><Shell size={42}/><span>첫 번째 길 · 완주</span></div><h2 id="finish-title">첫걸음이 여정이 되었어요.</h2><p>끝까지 걸어온 나에게<br/><b>첫걸음 스카프</b>를 선물합니다.</p><button className={s.primary} onClick={()=>{setStop(null);setWardrobe(true)}}>선물 확인하기 →</button><button className={s.textButton} onClick={reset}>다른 길로 다시 걷기</button></section>}
  {!stop&&!wardrobe&&!error&&<div className={s.controls}><span className={s.hint}>{started?'길을 누르면 그곳까지 걸어요 · 드래그로 둘러보기':'돌담 너머, 나를 위한 작은 여정이 시작됩니다'}</span><button className={s.walkButton} disabled={!ready} onClick={progress>=1?reset:toggleWalk}><span>{walking?'Ⅱ':'↟'}</span>{!ready?'맵 준비 중':progress>=1?'다른 길로 다시 걷기':walking?'잠시 멈추기':started?'이어서 걷기':'첫걸음 시작하기'}</button></div>}
  <footer className={s.footer}><div className={s.progressLabels}><span>출발</span><b>{Math.round(progress*100)}<small>%</small></b><span>작은 마을</span></div><div className={s.progress}><div style={{width:`${progress*100}%`}}/>{[22,59].map(p=><i key={p} style={{left:`${p}%`}}/>)}</div><div className={s.footnote}><span>산티아고에서 영감을 받은 창작 체험 맵</span><span>첫 구간 체험</span></div></footer>
 </main>;
}
