/**
 * 불당의 오체투지 절 1회 타임라인.
 * 앉은 상태 → 일어서기 → 합장 → 무릎 꿇기 → 이마를 낮추기
 * → 손바닥을 위로 들어 올리기 → 손을 내리고 일어나기 → 다시 앉기.
 *
 * UI/3D 쪽에서 동일한 단계를 쓰도록 프레임과 무관한 순수 보간 함수를 제공한다.
 */
export const FULL_PROSTRATION_SECONDS=10.6;
const smooth=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)};
export interface FullProstrationPose {
 standing:number;
 prayer:number;
 kneeling:number;
 prostrate:number;
 palmsUp:number;
 phase:'standing'|'prayer'|'kneeling'|'prostrating'|'palms-up'|'rising'|'sitting';
 done:boolean;
}
export function fullProstrationAt(seconds:number):FullProstrationPose {
 const t=Math.max(0,Number.isFinite(seconds)?seconds:0);
 const standing=smooth(t/1.25)*(1-smooth((t-9.1)/1.45));
 const prayer=smooth((t-.9)/.40)*(1-smooth((t-2.1)/.75)) +
   smooth((t-8.65)/.40)*(1-smooth((t-9.45)/.45));
 const kneeling=smooth((t-2.25)/1.35)*(1-smooth((t-7.55)/1.65));
 const prostrate=smooth((t-3.5)/1.22)*(1-smooth((t-6.9)/1.12));
 const palmsUp=smooth((t-5.0)/.60)*(1-smooth((t-6.15)/.60));
 const phase=t<1.25?'standing':t<2.35?'prayer':t<3.65?'kneeling':
  t<4.9?'prostrating':t<6.65?'palms-up':t<8.8?'rising':'sitting';
 return {standing,prayer:Math.min(1,prayer),kneeling,prostrate,palmsUp,phase,done:t>=FULL_PROSTRATION_SECONDS};
}
