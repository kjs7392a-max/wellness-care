/**
 * 마음 산책 2D 캐릭터 원화: 얼굴·헤어·연령을 서로 다른 벡터 파츠로 그린다.
 * 기존 3D 기본 도형 모델을 사용하지 않는다. 2D 전신/얼굴은 정확히 같은 소스.
 */
import { avatarOf, type AvatarId } from "../space-avatars";
import type { LookColors, WalkAge, WalkHairStyle } from "./walk-flow";

const shades = ["#201c24", "#41302b", "#714c39", "#956e51", "#a5a19b"];
const esc = (s: string) => s.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
const hairMarkup = (style: WalkHairStyle, color: string, lighter: string): string => {
  const back = style === "long" ? `<path d="M38 105Q22 72 34 35Q56 8 89 19Q119 25 123 62L132 157Q118 175 103 152L51 158Q28 175 28 152Z" fill="${color}"/>` :
    style === "bob" ? `<path d="M39 106Q26 85 30 51Q39 12 82 16Q127 18 126 76L130 134Q122 146 105 137L54 139Q32 146 29 132Z" fill="${color}"/>` :
    style === "shortBob" ? `<path d="M38 104Q26 66 36 41Q48 14 83 16Q122 20 124 69L119 111Q108 124 98 114L60 116Q40 126 38 104Z" fill="${color}"/>` : "";
  const front = style === "sidePart"
    ? `<path d="M35 92Q26 44 53 25Q84 7 110 30Q132 48 116 88Q112 64 98 44Q79 68 39 68Z" fill="${color}"/><path d="M50 48Q85 28 110 43" fill="none" stroke="${lighter}" stroke-width="3" opacity=".42"/>`
    : style === "crop" || style === "short"
    ? `<path d="M36 85Q25 46 51 28Q72 12 100 25Q125 35 123 83Q108 58 94 48Q64 69 38 65Z" fill="${color}"/>`
    : style === "long"
    ? `<path d="M35 82Q29 36 60 23Q104 6 121 47L117 90Q105 54 98 46Q76 66 38 62Z" fill="${color}"/><path d="M41 70Q32 112 35 153M118 70Q128 110 124 154" stroke="${lighter}" stroke-width="3" opacity=".4" fill="none"/>`
    : style === "bob" || style === "shortBob"
    ? `<path d="M33 83Q24 43 56 25Q94 10 118 38Q131 54 120 87Q110 60 103 48Q74 68 36 65Z" fill="${color}"/><path d="M42 55Q76 37 99 42" fill="none" stroke="${lighter}" stroke-width="3" opacity=".4"/>`
    : `<path d="M35 83Q26 44 54 26Q85 13 108 31Q125 46 120 83Q111 62 100 53Q78 66 38 62Z" fill="${color}"/>`;
  return back + front;
};
export function walkIllustration(id: AvatarId, appearance: LookColors, portrait = false): string {
  const a = avatarOf(id);
  if (!a) return "";
  const age: WalkAge = appearance.age ?? (a.age === 50 ? 50 : a.age === 40 ? 40 : a.age === 20 ? 20 : 30);
  const requested = appearance.style ?? "default";
  const style: WalkHairStyle = requested !== "default" ? requested :
    a.id === "haneul" ? "long" : a.id === "saebyeok" ? "bob" : a.id === "sol" ? "shortBob" :
    a.id === "bada" ? "short" : a.id === "noeul" ? "sidePart" : "crop";
  const maturity = (age - 20) / 10;
  const faceWidth = 43 - maturity * 0.55 + (id === "bada" ? 3 : 0) + (id === "haneul" ? -2 : 0);
  const jaw = age >= 50 ? 4 : age <= 30 ? -3 : 0;
  const hair = appearance.hair ?? (age >= 60 ? shades[4] : age >= 50 ? shades[2] : a.hair);
  const gray = age >= 50 && !appearance.hair;
  const lighter = gray ? "#dfddd8" : "#a7826b";
  const skin = a.skin;
  const shirt = appearance.top ?? a.shirt;
  const face = `<path d="M80 49C${80-faceWidth} 45 ${80-faceWidth-1} 79 ${80-faceWidth+3} 112Q${80-faceWidth+7} 143 80 ${152+jaw}Q${80+faceWidth-7} 143 ${80+faceWidth-3} 112C${80+faceWidth+1} 79 ${80+faceWidth} 45 80 49Z" fill="${skin}"/>`;
  const eyeY = age >= 50 ? 98 : 96;
  const eyeH = age >= 50 ? 5.8 : 7.4;
  const eyes = [-18,18].map((dx,index) => {
    const x=80+dx;
    const lash=a.gender==="f" ? `<path d="M${x-9} ${eyeY-2}Q${x} ${eyeY-11} ${x+9} ${eyeY-2}" fill="none" stroke="#4a302d" stroke-width="2.5" stroke-linecap="round"/>` : "";
    return `<path d="M${x-10} ${eyeY}Q${x} ${eyeY-11} ${x+10} ${eyeY}Q${x} ${eyeY+eyeH} ${x-10} ${eyeY}" fill="#fffaf6"/><ellipse cx="${x}" cy="${eyeY-1}" rx="4.7" ry="${eyeH}" fill="#443b3b"/><circle cx="${x-1.4}" cy="${eyeY-3}" r="1.8" fill="white"/>${lash}`;
  }).join("");
  const brows = [-18,18].map(dx=>`<path d="M${80+dx-9} ${eyeY-17}Q${80+dx} ${eyeY-23+maturity*.8} ${80+dx+9} ${eyeY-17}" stroke="${hair}" stroke-width="${age >= 50 ? 2.4:3.4}" fill="none" stroke-linecap="round"/>`).join("");
  const wrinkles = maturity < 2 ? "" :
    `<g stroke="#996d61" opacity="${(maturity-1)*.14}" stroke-width="1.8" fill="none" stroke-linecap="round">
      <path d="M42 94q-7 -3 -10 0M118 94q7 -3 10 0M45 109q-6 3 -8 7M115 109q6 3 8 7"/>
      ${maturity >= 3 ? '<path d="M59 66Q80 62 101 66M62 71Q80 68 98 71"/>' : ''}
      ${maturity >= 4 ? '<path d="M65 129q15 5 30 0M47 120q-4 8 -3 13M113 120q4 8 3 13"/>' : ""}
    </g>`;
  const hairShape = hairMarkup(style, hair, lighter);
  const silver = gray ? `<path d="M41 54Q55 29 72 28M104 30Q119 40 120 64" stroke="#ddd7d1" stroke-width="${age===60 ? 5 : 2.5}" stroke-linecap="round" opacity=".65" fill="none"/>` : "";
  const body = `<path d="M43 168Q58 156 80 158Q102 156 117 168L145 247H15Z" fill="${shirt}"/><path d="M67 159Q80 182 93 159" fill="none" stroke="#f6ebe4" stroke-width="7"/>`;
  const faceShape = `<ellipse cx="38" cy="105" rx="6" ry="10" fill="${skin}"/><ellipse cx="122" cy="105" rx="6" ry="10" fill="${skin}"/>${face}`;
  const adorn = a.glasses ? '<g stroke="#514d53" stroke-width="2.6" fill="none"><rect x="49" y="88" width="25" height="23" rx="9"/><rect x="86" y="88" width="25" height="23" rx="9"/><path d="M74 98q6 -4 12 0"/></g>' : "";
  const outline = `<path d="M73 116Q80 121 87 116" fill="none" stroke="#bc8076" stroke-width="1.5"/><path d="M68 132Q80 ${age>=50?136:140} 92 132" stroke="#a75f65" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
  const bg = portrait ? `<circle cx="80" cy="96" r="78" fill="${a.bg}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${portrait?'18 15 124 155':'0 0 160 250'}" width="${portrait?256:320}" height="${portrait?256:500}">
    ${bg}<g>${body}${faceShape}${brows}${eyes}
    <ellipse cx="48" cy="117" rx="9" ry="5" fill="#f4a8a0" opacity=".20"/>
    <ellipse cx="112" cy="117" rx="9" ry="5" fill="#f4a8a0" opacity=".20"/>
    ${outline}${wrinkles}${hairShape}${silver}${adorn}</g></svg>`;
}
export const walkIllustrationUrl = (id: AvatarId, appearance: LookColors, portrait = false) =>
  "data:image/svg+xml;charset=utf-8," + encodeURIComponent(walkIllustration(id,appearance,portrait));
