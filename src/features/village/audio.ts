import {spaceRoom,clampVolume,type SoundPref,type SpaceId} from '../wellness/space';
import {createRoomPlayback,createRoomPlaylist,playlistStart,type RoomPlaylist} from '../wellness/room-playback';
export interface VillageMedia {src:string;currentTime:number;volume:number;muted:boolean;loop:boolean;play():Promise<void>;pause():void}
export interface SoundState {room:SpaceId|null;index:number;playing:boolean;blocked:boolean;failed:boolean}
export function createVillageAudio(media:VillageMedia,pref:SoundPref,changed:(s:SoundState)=>void){
 const playback=createRoomPlayback();let room:SpaceId|null=null,playlist:RoomPlaylist|null=null,version=0,suspended=false,unlocked=false;
 let state:SoundState={room:null,index:0,playing:false,blocked:false,failed:false};
 const report=(patch:Partial<SoundState>)=>{state={...state,...patch};changed({...state})};
 const apply=()=>{media.muted=!pref.on;media.volume=clampVolume(pref.volume)};
 async function play(){if(!room||!pref.on||suspended||!playback.active)return;const request=++version;apply();report({blocked:false,failed:false});const ok=await playlist!.play();if(request!==version||!playback.active)return;report({playing:ok,blocked:!ok})}
 return {
  /** Unlock this same element during the first pointer/key gesture, before the walk finishes. */
  unlock(){if(unlocked||room||!playback.active)return;unlocked=true;const request=++version;media.muted=true;media.src='/wellness/village/silence.wav';void playback.play(media).then(ok=>{if(!ok)unlocked=false;if(request===version){playback.pause(media);apply()}})},
  setRoom(id:SpaceId|null){if(room===id)return;++version;playlist?.pause();playback.pause(media);media.currentTime=0;room=id;playlist=null;report({room:id,index:0,playing:false,blocked:false,failed:false});if(!id)return;const r=spaceRoom(id),sources=r.audio?.map(t=>t.src)??(r.sound?[r.src]:[]);if(!sources.length)return;const start=playlistStart(sources.length);media.src=sources[start];media.loop=sources.length===1;apply();playlist=createRoomPlaylist(media,sources as [string,...string[]],playback,index=>report({index}),start);report({index:start});void play()},
  setPref(next:SoundPref){pref={on:next.on,volume:clampVolume(next.volume)};apply();if(!pref.on){++version;playlist?.pause();report({playing:false,blocked:false})}else void play()},
  suspend(on:boolean){if(suspended===on)return;suspended=on;if(on){++version;playlist?.pause();playback.pause(media);report({playing:false})}else void play()},
  retry:play,
  playing(){if(room&&pref.on&&!suspended&&playback.active)report({playing:true,blocked:false,failed:false})},
  async next(ended=false){if(!room||!playlist||!playback.active)return;const request=++version;const ok=await(ended?playlist.ended():playlist.next());if(request!==version||!playback.active)return;if(!ok){playlist.pause();report({playing:false,failed:true})}},
  async failed(){if(!room||!playlist||!pref.on||suspended)return;const request=++version;const ok=await playlist.failed();if(request!==version||!playback.active)return;if(!ok){playlist.pause();report({playing:false,failed:true})}},
  dispose(){++version;playlist?.pause();playback.dispose();media.pause();room=null},
 };
}
export type VillageAudio=ReturnType<typeof createVillageAudio>;
