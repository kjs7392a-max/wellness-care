/** 얼굴 선택 이미지는 산책 장면과 동일한 2D 원화를 사용한다. 전신은 노출하지 않는다. */
import { AVATARS, type AvatarId } from "../space-avatars";
import type { LookColors } from "./walk-flow";
import { walkIllustrationUrl } from "./walk-2d-art";

const cached = new Map<string, Partial<Record<AvatarId,string>>>();

export function renderWalkPortraits(appearance:LookColors={hair:null,top:null}):Partial<Record<AvatarId,string>> {
  const key=JSON.stringify([appearance.age??null,appearance.style??"default",appearance.hair??null,appearance.top??null]);
  const prior=cached.get(key);
  if(prior) return prior;
  const portraits:Partial<Record<AvatarId,string>>={};
  for(const a of AVATARS) portraits[a.id]=walkIllustrationUrl(a.id,appearance,true);
  cached.set(key,portraits);
  return portraits;
}
