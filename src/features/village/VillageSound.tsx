'use client';
import {useEffect,useRef,useState} from 'react';
import {createVillageAudio,type SoundState,type VillageAudio} from './audio';
import {SOUND_PREF_KEY,parseSoundPref,setVolume,spaceRoom,toggleSound,type SoundPref,type SpaceId} from '../wellness/space';
import {createMeditationGuide,pickKoreanVoice,type MeditationGuide} from '../wellness/meditation-voice';
import s from './village.module.css';
function load(){try{return parseSoundPref(localStorage.getItem(SOUND_PREF_KEY))}catch{return parseSoundPref(null)}}
export default function VillageSound({room,active}:{room:SpaceId|null;active:boolean}){
 const ref=useRef<HTMLAudioElement>(null),control=useRef<VillageAudio|null>(null),guide=useRef<MeditationGuide|null>(null),prefRef=useRef<SoundPref>(load());
 const [pref,setPref]=useState(prefRef.current),[state,setState]=useState<SoundState>({room:null,index:0,playing:false,blocked:false,failed:false}),[guideOn,setGuideOn]=useState(false),[volumeOk,setVolumeOk]=useState(true);
 useEffect(()=>{const el=ref.current!;const initialVolume=el.volume;el.volume=.5;setVolumeOk(Math.abs(el.volume-.5)<.01);el.volume=initialVolume;
  const player=createVillageAudio(el,prefRef.current,setState);control.current=player;
  const unlock=()=>player.unlock();window.addEventListener('pointerdown',unlock,{capture:true});window.addEventListener('keydown',unlock,{capture:true});
  return()=>{window.removeEventListener('pointerdown',unlock,true);window.removeEventListener('keydown',unlock,true);guide.current?.stop();player.dispose();control.current=null};
 },[]);
 useEffect(()=>{guide.current?.stop();guide.current=null;setGuideOn(false);control.current?.setRoom(room)},[room]);
 useEffect(()=>{const update=()=>{const off=!active||document.hidden;control.current?.suspend(off);if(off)guide.current?.stop()};update();document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update)},[active]);
 const change=(p:SoundPref)=>{prefRef.current=p;setPref(p);control.current?.setPref(p);guide.current?.setVolume(p.volume);if(!p.on)guide.current?.stop();try{localStorage.setItem(SOUND_PREF_KEY,JSON.stringify(p))}catch{}};
 const voice=()=>{if(guide.current?.playing){guide.current.stop();return}if(!ref.current||!('speechSynthesis'in window))return;const selected=pickKoreanVoice(speechSynthesis.getVoices());if(!selected)return;guide.current?.stop();const g=createMeditationGuide({synth:speechSynthesis,makeUtterance:text=>new SpeechSynthesisUtterance(text),voice:selected,onChange:setGuideOn});guide.current=g;g.setVolume(pref.volume);ref.current.currentTime=0;g.start(0);if(!pref.on)change(toggleSound(pref));else void control.current?.retry()};
 const r=room?spaceRoom(room):null,track=r?.audio?.[state.index];
 return <><audio ref={ref} data-village-audio preload="none" onPlaying={()=>control.current?.playing()} onEnded={()=>void control.current?.next(true)} onError={()=>void control.current?.failed()} onTimeUpdate={e=>guide.current?.tick(e.currentTarget.currentTime)}/>{r&&active&&<section className={s.sound} aria-label={r.name+' 소리'}>
  <div className={s.soundRow}><button onClick={()=>pref.on&&(state.blocked||state.failed)?control.current?.retry():change(toggleSound(pref))} aria-label={state.playing?'소리 멈추기':'소리 듣기'} aria-pressed={state.playing}>{state.playing?'♫ 소리 켜짐':'♫ 소리 듣기'}</button>{volumeOk?<input type="range" min="0" max="100" aria-label="공간 음량" value={Math.round(pref.volume*100)} onChange={e=>change(setVolume(pref,Number(e.currentTarget.value)/100))}/>:<small>기기 음량으로 조절</small>}{r.voiceGuide&&<button onClick={voice} aria-pressed={guideOn}>{guideOn?'안내 멈추기':'명상 안내'}</button>}{r.audio&&r.audio.length>1&&<button onClick={()=>void control.current?.next()} aria-label="다음 곡">↠</button>}</div>
  <small className={s.track}>{track?.title??'싱잉볼 · 마음쉼터의 소리'}</small>
  {(state.blocked||state.failed)&&<small role="status">{state.failed?'음원을 불러오지 못했어요. 소리 듣기를 눌러 다시 시도해 주세요.':'소리 듣기를 눌러 재생해 주세요.'}</small>}
  {track&&<details><summary>음원 출처</summary><div><a href={track.sourceUrl} target="_blank" rel="noreferrer">{track.title}</a><span>{track.artist}</span>{track.license&&<a href={track.license.url} target="_blank" rel="noreferrer">{track.license.label}</a>}</div></details>}
 </section>}</>;
}
