'use client';
import {useEffect,useRef,useState} from 'react';
import {PLACES,NODES,EDGES,START,SEATS,placeOf,type RoomId} from './navigation';
import type {VillageStage,VillageFrame,LabelPoint} from './scene';
import s from './village.module.css';
import VillageSound from './VillageSound';
import {koreanSeason,SEASON_KO} from './garden-seasons';
export interface VillageProps{onClose():void;onList():void;onProfile?:()=>void;avatarId?:string;active?:boolean;pilotVillage?:boolean;/** 마음 산책(AI 상담사와 걸으며 이야기 · 2026-12-12) — 있으면 아래 메뉴에 한 칸 더 */onWalk?:()=>void}
function WalkIcon(){return <svg viewBox="0 0 32 32" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M6 27q5-10 10-12t10-11"/><path d="M16 15q-6-1-8-7 6 0 8 7Zm4-4q1-6 7-7 0 6-7 7Z"/><path d="M4 28h24"/></svg>}
function BuildingIcon({id}:{id:RoomId}){return <svg viewBox="0 0 32 32" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">{id==='temple'?<><path d="M3 13q6 1 13-8 7 9 13 8M5 16h22M7 16v11h18V16M12 27v-8h8v8M4 28h24"/><path d="m4 13-1 3h26l-1-3"/></>:id==='meditation'?<><ellipse cx="16" cy="10" rx="13" ry="5"/><path d="M4 11v14q12 7 24 0V11M12 28V15m8 13V15"/><ellipse cx="16" cy="9" rx="3" ry="1"/></>:id==='cathedral'?<><path d="M5 28V12l3-8 3 8v16m10 0V12l3-8 3 8v16M11 15l5-5 5 5M3 28h26M14 28v-7a2 2 0 0 1 4 0v7"/><circle cx="16" cy="17" r="2"/></>:<><path d="M5 28V14L16 5l11 9v14M3 28h26M13 28v-8a3 3 0 0 1 6 0v8M16 6V1m-3 3h6"/><path d="M8 16h3m10 0h3"/></>}</svg>}
export default function Village({onClose,onList,onProfile,avatarId='haneul',active=true,onWalk,pilotVillage=false}:VillageProps){
 const canvas=useRef<HTMLCanvasElement>(null),stage=useRef<VillageStage|null>(null),labels=useRef<Partial<Record<RoomId,HTMLButtonElement|null>>>({}),lastAvatar=useRef(avatarId);
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[load,setLoad]=useState({done:0,total:9}),[map,setMap]=useState(false),[showSeats,setShowSeats]=useState(false),[wishMade,setWishMade]=useState(false),[landmarkOnRoute,setLandmarkOnRoute]=useState<'pond'|'wish-stone'|null>(null),[frame,setFrame]=useState<VillageFrame>({position:{...START},moving:false,near:null,destination:null,remaining:0,room:null,seat:null,posture:'standing',landmark:null,coinCount:0,templeActivity:null});
 useEffect(()=>{let off=false;import('./scene').then(({createVillage})=>{if(off||!canvas.current)return;try{stage.current=createVillage(canvas.current,{frame:f=>{if(!off)setFrame(f)},loading:(done,total)=>{if(!off)setLoad({done,total})},labels:points=>{for(const p of points){if(p.seat)continue;const el=labels.current[p.id];if(el){el.style.display=p.visible?'flex':'none';el.style.transform=`translate(${p.x}px,${p.y}px) translate(-50%,-100%)`}}},ready:()=>{if(!off)setReady(true)},error:()=>{if(!off)setFailed(true)}},lastAvatar.current,{pilotVillage});stage.current.setActive(active)}catch{setFailed(true)}}).catch(()=>{if(!off)setFailed(true)});return()=>{off=true;stage.current?.dispose();stage.current=null}},[]);
 useEffect(()=>{stage.current?.setActive(active);if(!active)setMap(false)},[active]);
 useEffect(()=>{if(ready&&avatarId!==lastAvatar.current){lastAvatar.current=avatarId;stage.current?.setAvatar(avatarId)}},[avatarId,ready]);
 const choose=(id:RoomId)=>{if(!ready||failed)return;setMap(false);setShowSeats(false);setWishMade(false);setLandmarkOnRoute(null);stage.current?.go(id)};
 const visit=(id:'pond'|'wish-stone')=>{if(!ready||failed)return;setMap(false);setShowSeats(false);setWishMade(false);setLandmarkOnRoute(id);stage.current?.visitLandmark(id)};
 const open=()=>{const id=frame.near;if(id&&stage.current?.canEnter(id)){stage.current.enter(id)}};
 const showMap=()=>{stage.current?.pause();setMap(!map)};
 const selectSeat=(id:string)=>{stage.current?.sit(id);setShowSeats(false)};
 const mx=(x:number)=>(x+48)*2.55,my=(z:number)=>(z+55)*2.55;
 const destination=frame.destination?placeOf(frame.destination):null;
 return <main className={[s.world,(frame.room||frame.posture!=='standing')?s.inside:''].join(' ')} style={{display:active?undefined:'none'}} aria-label="마음정원 3D 지도">
  <canvas ref={canvas} className={s.canvas} tabIndex={0} aria-label="마음정원 마을. 네 건물과 소원 비석, 연못 사이를 캐릭터가 자동으로 걸어갑니다."/>
  <div className={s.shade}/>
  <VillageSound room={ready&&!failed?frame.room:null} active={active}/>
  <header className={s.header}><button className={s.back} onClick={onClose} aria-label="마을 나가기">←</button><div className={s.brand}><span>{pilotVillage?'마음정원 · 마을 시범':'마음정원'}</span><small>{frame.room?placeOf(frame.room).name+' · 편안하게 머무르세요':pilotVillage?'한국 계절 자동 적용 · '+SEASON_KO[koreanSeason()]+' 정원':'나의 속도로 머무는 곳'}</small></div><div className={s.tools}>{onProfile&&<button onClick={()=>{stage.current?.pause();onProfile()}}>캐릭터</button>}<button onClick={onList} className={s.listButton}>목록</button><button onClick={showMap} aria-expanded={map}>지도</button></div></header>
  <div className={s.worldLabels} aria-label="마을 건물">{PLACES.map(p=><button key={p.id} ref={el=>{labels.current[p.id]=el}} className={s.buildingLabel} disabled={!ready} onClick={()=>choose(p.id)} aria-label={p.name+' 입구로 이동'}><BuildingIcon id={p.id}/><span>{p.name}</span><small>↗</small></button>)}</div>
  {map&&<aside className={s.map} role="dialog" aria-label="마음정원 지도"><div className={s.panelHead}><b>오늘, 어디에 머물까요?</b><button onClick={()=>setMap(false)} aria-label="지도 닫기">×</button></div><svg viewBox="0 0 245 245" role="group" aria-label="네 공간과 현재 위치를 보여 주는 마을 지도"><rect width="245" height="245" rx="15" fill="#e6e8d8"/><ellipse cx="75" cy="177" rx="14" ry="18" fill="#a3b5a8"/><circle cx={mx(0)} cy={my(4)} r="18" fill="#d6d6bd"/>
{pilotVillage&&<g pointerEvents="none">
  <ellipse cx={mx(-6.6)} cy={my(11.4)} rx="13" ry="17" fill="#87b7bb" stroke="#60949b" strokeWidth="2"/>
  <text x={mx(-6.6)} y={my(11.4)+3} fontSize="8" textAnchor="middle" fill="#285e66">연못</text>
  <circle cx={mx(5.7)} cy={my(6.2)} r="5" fill="#a2987f"/>
  <text x={mx(5.7)+7} y={my(6.2)-5} fontSize="7" fill="#635743">비석</text>
</g>}{EDGES.map(([a,b])=><line key={a+b} x1={mx(NODES[a].x)} y1={my(NODES[a].z)} x2={mx(NODES[b].x)} y2={my(NODES[b].z)} stroke="#bab69c" strokeWidth="5" strokeLinecap="round"/>)}{PLACES.map(p=><g key={p.id} role="button" tabIndex={0} aria-label={'지도에서 '+p.name+' 입구로 이동'} onClick={()=>choose(p.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(p.id)}}} className={s.mapPlace}><circle cx={mx(p.position.x)} cy={my(p.position.z)} r="14" fill={frame.destination===p.id?'#7d8b64':'#f8f5e8'} stroke="#a9b295"/><text x={mx(p.position.x)} y={my(p.position.z)+3} textAnchor="middle" fill={frame.destination===p.id?'#fff8e8':'#48614c'}>{p.name}</text><path d={`M${mx(p.position.x)} ${my(p.position.z)+16}L${mx(p.door.x)} ${my(p.door.z)}`} stroke="#acaa91" strokeWidth="3"/></g>)}<circle cx={mx(frame.position.x)} cy={my(frame.position.z)} r="5" fill="#c69d52" stroke="#fff" strokeWidth="2"/><text x={mx(0)+9} y={my(34)+2} fill="#6d7a65">입구</text></svg><p>{pilotVillage?"건물을 선택해 걸어가는 길에 연못과 소원 비석이 있습니다.":"건물과 정원의 명소를 선택하면 캐릭터가 자동으로 걸어갑니다."}</p></aside>}
  {!ready&&!failed&&<section className={s.loading} role="status"><div className={s.loadingIcon}>⌂</div><h1>마음정원에 들어가고 있어요.</h1><p>건물과 정원의 3D 공간을 준비합니다.</p><div className={s.loadTrack}><i style={{width:`${load.done/load.total*100}%`}}/></div><small>{load.done} / {load.total}</small></section>}
  {failed&&<section className={s.error} role="alert"><h2>마을을 불러오지 못했어요.</h2><p>연결 상태와 브라우저의 그래픽 지원을 확인해 주세요.</p><button onClick={()=>window.location.reload()}>다시 불러오기</button><button onClick={onList}>공간 목록으로 보기</button></section>}
  {ready&&!failed&&<>
   <div className={s.status} style={!frame.room&&!frame.moving?{bottom:pilotVillage?115:180}:undefined} aria-live="polite">
    {frame.moving ? <span>{frame.destination ? placeOf(frame.destination).name : landmarkOnRoute==='pond' ? '소원 연못' : landmarkOnRoute==='wish-stone' ? '소원 비석' : '선택한 공간'}으로 걸어가고 있어요.</span> : frame.room ? (frame.posture==='standing' && !frame.moving ?
      <>
       <span>{placeOf(frame.room).name} · 앉을 자리를 선택해 주세요.</span>
       <div className={s.actions}>
        <button type="button" onClick={()=>setShowSeats(v=>!v)} aria-expanded={showSeats}>자리 직접 선택</button>
        <button type="button" onClick={()=>{setShowSeats(false);stage.current?.autoSeat()}}>자동으로 앉기</button>
       </div>
      </> : frame.posture==='seated' ?
      <><span>{frame.room==='temple'&&pilotVillage?(frame.templeActivity==='bowing'?'불당 · 절을 올리고 있어요.':frame.templeActivity==='meditating'?'불당 · 고요하게 명상하고 있어요.':'불당 · 절하거나 명상할 수 있어요.'):placeOf(frame.room).name+' · 편안하게 머무르세요.'}</span>
       {pilotVillage&&frame.room==='temple'&&<div className={s.actions}>
        <button type="button" disabled={frame.templeActivity==='bowing'} onClick={()=>stage.current?.templeAction('bow')}>🙏 절하기</button>
        <button type="button" onClick={()=>stage.current?.templeAction(frame.templeActivity==='meditating'?'stop':'meditate')}>{frame.templeActivity==='meditating'?'명상 마치기':'🧘 명상하기'}</button>
       </div>}
       <button type="button" onClick={()=>setShowSeats(v=>!v)} aria-expanded={showSeats}>자리 변경</button>
       <button type="button" onClick={()=>{setShowSeats(false);stage.current?.exit()}}>나가기</button>
      </> : <span>{placeOf(frame.room).name} · 자리로 이동하고 있어요.</span>)
      : frame.landmark==='pond' ? <><span>소원 연못 · 잠시 마음을 쉬어가세요.</span><button type="button" onClick={()=>stage.current?.tossCoin()}>🪙 동전 던지기</button><span>던진 동전 {frame.coinCount}개 · 실제 결제 없이 마음만 담아요.</span></> : frame.landmark==='wish-stone' ? <><span>소원 비석 · 바라는 마음을 떠올려 보세요.</span><button type="button" onClick={()=>setWishMade(true)}>{wishMade?'소원을 마음에 담았어요':'소원 빌기'}</button></> : <span>{pilotVillage?'교회·성당·불당·명상룸으로 걸어가는 길에서 정원을 둘러보세요.':'건물이나 정원의 명소를 골라 걸어가 보세요.'}</span>}
   </div>
   {pilotVillage && !!frame.room && !frame.moving && (
    <div role="group" aria-label="실내 카메라 방향 조작" style={{
      position:'absolute',top:105,right:16,zIndex:8,
      display:'flex',flexDirection:'column',gap:6,padding:'10px 12px',
      background:'rgba(249,247,237,.92)',color:'#354e3f',borderRadius:14,
      border:'1px solid #c9d0be',boxShadow:'0 4px 18px #233b3026'
    }}>
      <span style={{fontSize:11,fontWeight:700}}>마우스 드래그로 좌우 360° · 상하 보기</span>
      <span style={{fontSize:11}}>휠로 확대·축소</span>
      {frame.room==='temple'&&<button type="button" onClick={()=>stage.current?.setViewFocus('altar')}
        style={{padding:'7px 11px',border:'1px solid #bbc7b5',borderRadius:9,background:'#ebeee4',color:'#35543c',cursor:'pointer'}}>불상 정면 보기</button>}
      <button type="button" onClick={()=>stage.current?.resetView()}
        style={{padding:'7px 11px',border:'1px solid #bbc7b5',borderRadius:9,background:'#f7f4e8',color:'#35543c',cursor:'pointer'}}>인물 중심으로 시점 초기화</button>
    </div>
   )}
   {pilotVillage && !frame.room && frame.landmark && (
    <aside aria-label="지나가는 정원의 풍경" style={{
      position:'absolute',left:16,top:105,zIndex:6,
      padding:'11px 13px',maxWidth:'min(290px,75vw)',
      borderRadius:16,background:'rgba(250,248,234,.92)',
      border:'1px solid rgba(255,255,255,.8)',boxShadow:'0 4px 22px #20372b22',
      color:'#355142',display:'flex',flexDirection:'column',gap:6
    }}>
      <strong style={{fontSize:13}}>{frame.landmark==='pond'?'🪷 소원 연못':'🪨 소원 비석'}</strong>
      <span style={{fontSize:11,lineHeight:1.6}}>{frame.landmark==='pond'?'연못을 지나며 마음속으로 소원을 빌어 보세요.':'잠시 바라는 마음을 떠올려 보세요.'}</span>
      {frame.landmark==='pond'?
        <button type="button" onClick={()=>stage.current?.tossCoin()} style={{cursor:'pointer',padding:'8px 11px',borderRadius:10,border:'1px solid #cbbda1',background:'#f3ebd8',color:'#4d654f'}}>동전 던지기 · {frame.coinCount}회</button>:
        <button type="button" onClick={()=>setWishMade(true)} style={{cursor:'pointer',padding:'8px 11px',borderRadius:10,border:'1px solid #cbbda1',background:'#f3ebd8',color:'#4d654f'}}>{wishMade?'마음에 담았어요':'조용히 소원 빌기'}</button>
      }
    </aside>
   )}
   {frame.room && showSeats && frame.posture==='seated' && (
    <div style={{position:'absolute',bottom:110,left:12,right:12,zIndex:8,padding:12,borderRadius:16,background:'rgba(255,255,255,0.96)',boxShadow:'0 8px 24px #172c2240'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8,color:'#354e3f',fontWeight:700}}>
       <span>다른 자리 선택</span><button type="button" onClick={()=>setShowSeats(false)}>닫기</button>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:8}}>
       {SEATS.filter(seat=>seat.room===frame.room).map(seat=>
        <button type="button" key={seat.id} onClick={()=>selectSeat(seat.id)} style={{padding:12,border:'1px solid #b7ccbd',borderRadius:10,background:'#ecf4ed',color:'#315744',fontWeight:700}}>
          {seat.number}번 자리
        </button>)}
      </div>
    </div>
   )}
   {!frame.room && !frame.moving && frame.posture==='standing'&&<nav className={[s.destinations,onWalk?s.withWalk:''].join(' ')} style={{gridTemplateColumns:pilotVillage?'repeat(4,minmax(0,1fr))':'repeat(3,minmax(0,1fr))',width:'min(580px,calc(100% - 28px))'}} aria-label="마음정원 마을의 공간과 명소">
    {PLACES.map(p=><button key={p.id} onClick={()=>choose(p.id)} aria-pressed={frame.destination===p.id} className={frame.destination===p.id?s.selected:''}><BuildingIcon id={p.id}/><span>{p.name}</span></button>)}
    {!pilotVillage && <>
     <button type="button" onClick={()=>visit('pond')} aria-pressed={frame.landmark==='pond'}><span aria-hidden="true">🪷</span><span>소원 연못</span></button>
     <button type="button" onClick={()=>visit('wish-stone')} aria-pressed={frame.landmark==='wish-stone'}><span aria-hidden="true">🪨</span><span>소원 비석</span></button>
    </>}
    {onWalk&&<button data-village-walk onClick={()=>{stage.current?.pause();onWalk()}} className={s.walk} aria-label="마음정원 — AI 상담사와 이야기하기"><WalkIcon/><span>마음정원</span></button>}
   </nav>}
   <p className={s.help}>{pilotVillage?"연못과 소원 비석은 가는 길에서 자연스럽게 만납니다. 가까이 가면 체험할 수 있어요.":"한 마을 안의 네 공간과 소원 연못·비석을 걸으며 둘러보세요."}</p>
  </>}
 </main>;
}
