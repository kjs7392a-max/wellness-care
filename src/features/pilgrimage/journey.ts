export type Trail = 'forest' | 'village';
export type Stop = 'fork' | 'rest' | 'finish';
export const SAVE_KEY = 'wellness:camino-first-walk:v1';
export const STOPS = [
 {id:'fork' as const, progress:.22, title:'나의 길을 고르는 시간'},
 {id:'rest' as const, progress:.59, title:'참나무 아래 쉼터'},
 {id:'finish' as const, progress:1, title:'작은 마을에 도착했어요'},
];
export const PATHS: Record<Trail, readonly [number,number][]> = {
 forest:[[0,8],[0,-7],[-4,-23],[-6,-34],[-19,-50],[-21,-68],[-8,-84],[-3,-101],[8,-119],[4,-138],[0,-153]],
 village:[[0,8],[0,-7],[-4,-23],[-6,-34],[10,-49],[15,-67],[-8,-84],[-3,-101],[8,-119],[4,-138],[0,-153]],
};
export function nextDistance(distance:number, seconds:number, length:number){
 if(!Number.isFinite(distance)||!Number.isFinite(seconds)||!Number.isFinite(length)||length<=0)return 0;
 return Math.min(length,Math.max(0,distance)+Math.max(0,Math.min(seconds,.1))*4.4);
}
export function nextStop(progress:number, visited:ReadonlySet<Stop>):Stop|null {
 return STOPS.find(s=>progress>=s.progress&&!visited.has(s.id))?.id??null;
}
export function readReward(value:string|null):{scarf:boolean;equipped:boolean}{
 try{const data=JSON.parse(value??'null');return {scarf:data?.scarf===true,equipped:data?.scarf===true&&data?.equipped===true}}catch{return {scarf:false,equipped:false}}
}
