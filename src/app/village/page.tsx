import type {Metadata} from 'next';
import VillageEntry from '@/features/village/VillageEntry';
export const metadata:Metadata={title:'마음마을 · 웰니스 케어',description:'정원에서 불당·교회·성당·명상룸을 골라 걸어가고, 나에게 맞는 공간에 머물러 보세요.'};
export default function VillagePage(){return <VillageEntry/>}
