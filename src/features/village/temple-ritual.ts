import type {RoomId} from './navigation';
const smooth=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)};
export const TEMPLE_RITUAL_SECONDS=8.8;
export function ritualFor(room:RoomId|null){return room==='temple'}
/** One full sequence: palms together, kneel, prostrate, return upright, settle into sitting. */
export function templeRitual(seconds:number){
 const t=Math.max(0,Number.isFinite(seconds)?seconds:0),kneel=smooth((t-1.5)/1.3),bow=smooth((t-2.8)/1.5)*(1-smooth((t-5.1)/1.4)),settle=smooth((t-7.4)/1.4);
 return {prayer:smooth(t/.7)*(1-settle),kneel,bow,settle,phase:t<1.5?'praying' as const:'bowing' as const,done:t>=TEMPLE_RITUAL_SECONDS};
}
export type TempleRitual=ReturnType<typeof templeRitual>;
