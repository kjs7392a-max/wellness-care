/** Picture responses are expressive only. They never contribute to a clinical score. */
// Images, questions and choices follow the user-confirmed final 마음온도 site.
export const MIND_IMAGES = [
  { id: "maeum-afterimage", title: "마음의 잔상", src: "/wellness/mind-card/maeum-afterimage.jpg", alt: "가지를 넓게 펼친 나무의 흑백 사진", question: "이 형태가 가장 먼저 떠오르게 하는 것은?", choices: ["관계의 연결", "무한한 확장", "뿌리와 가지", "뻗어나가는 에너지"] },
  { id: "maeum-atmosphere", title: "마음의 분위기", src: "/wellness/mind-card/maeum-atmosphere.jpg", alt: "분홍색과 파란색 형태가 방사형으로 이어지는 대칭 패턴", question: "이 패턴이 주는 느낌은?", choices: ["질서와 균형", "신비로운 의미", "완벽한 조화", "생동하는 움직임"] },
  { id: "maeum-intuition", title: "직관의 선택", src: "/wellness/mind-card/maeum-intuition.jpg", alt: "검정과 회색 곡선이 물결처럼 이어지는 추상 이미지", question: "이 이미지를 보며 가장 먼저 드는 느낌은?", choices: ["숨겨진 패턴", "고요한 깊이", "강렬한 감정", "자연스러운 흐름"] },
] as const;

export const MIND_TEST_IMAGE_COUNT = 3;
/** Keep the final original's three pictures in order; retained argument supports existing callers. */
export function drawMindImageOrder(_random: () => number = Math.random): number[] {
  return MIND_IMAGES.map((_, index) => index);
}

/** Reflect the chosen words, without inferring personality, symptoms or a need for treatment. */
const PICTURE_DIRECTING: readonly (readonly string[])[] = [
  [
    "넓게 뻗은 가지들 사이에서 먼저 관계를 보았네요. 한 나무에 붙어 있어도 가지마다 향하는 곳은 다릅니다. 가까움이 꼭 같은 방향을 뜻하지 않는다는 장면으로 읽어볼 수 있어요.",
    "나무의 윤곽보다 그 너머로 열리는 공간이 먼저 들어왔네요. 끝을 정하지 않은 가지처럼, 가능성은 완성된 계획보다 여백으로 다가오기도 합니다. 아직 이름 붙이지 않은 쪽에 시선이 머문 선택이에요.",
    "위로 뻗은 가지와 아래를 받치는 뿌리를 함께 떠올렸네요. 눈에 드러나는 변화보다 그것을 가능하게 하는 바탕을 본 셈입니다. 익숙함을 멈춤이 아니라 다시 뻗어나갈 기반으로 읽어볼 수 있어요.",
    "정지된 사진에서 뻗어나가는 힘을 읽었네요. 가지의 끝은 도착점이 아니라 다음 방향이 시작되는 자리처럼 보입니다. 이 선택의 중심에는 완성된 모습보다 움직이는 과정이 있어요.",
  ],
  [
    "겹쳐진 색과 형태 속에서 질서와 균형을 골랐네요. 복잡함을 없애기보다, 그 안에서 중심과 간격을 찾아보는 시선입니다. 모든 요소가 같지 않아도 하나의 틀 안에 놓일 수 있다는 장면이에요.",
    "대칭을 이루는 패턴에서 설명되지 않은 의미를 골랐네요. 같은 형태가 되풀이되어도 어디를 보느냐에 따라 다른 장면이 열립니다. 하나의 답으로 닫기보다 여러 뜻이 겹친 채 두는 감상에 가까워요.",
    "서로 다른 색이 부딪히는 장면에서 조화를 골랐네요. 조화는 모두 같은 색이 되는 일이 아니라 각자의 차이가 전체 안에 자리를 얻는 모습일 수도 있어요. 잘 맞추는 일보다 함께 놓이는 방식에 주목한 선택입니다.",
    "대칭적인 그림에서도 멈춤보다 움직임을 보았네요. 중심은 그대로인데 바깥으로 향하는 색과 선은 계속 펼쳐지는 듯합니다. 균형을 고정된 상태보다 움직이며 맞춰가는 과정으로 읽어볼 수 있어요.",
  ],
  [
    "겹쳐 흐르는 곡선에서 숨겨진 패턴을 골랐네요. 흩어진 모양 사이의 닮은 부분이 장면을 새롭게 묶어줍니다. 설명할 수 없는 것을 억지로 정리하기보다, 한 가지 연결이 보이는 순간에 머무는 감상이에요.",
    "검정과 회색이 뒤섞인 그림에서 고요한 깊이를 골랐네요. 움직임이 사라져서가 아니라 그 움직임을 담을 넓이가 있어서 고요할 수도 있습니다. 이 장면의 여백을 비어 있음과는 조금 다르게 읽어볼 수 있어요.",
    "구체적인 대상이 없는 그림에서 강렬한 감정을 골랐네요. 무엇을 그렸는지보다 선의 굴곡과 명암의 대비가 먼저 말을 건넨 셈입니다. 그 감정에 곧바로 이름이나 이유를 붙이지 않아도 감상은 이미 시작되어 있어요.",
    "경계가 굽이치는 그림에서 자연스러운 흐름을 골랐네요. 선이 곧지 않아도 그림은 끊어지지 않고 이어집니다. 매끄러움보다 이어지는 방향 자체에 의미를 둔 선택으로 읽어볼 수 있어요.",
  ],
];
export function pictureDirecting(imageIndex: number, choice: number | null): string {
  if (!Number.isInteger(imageIndex) || !Number.isInteger(choice) || imageIndex < 0 || choice === null || choice < 0) return "";
  return PICTURE_DIRECTING[imageIndex]?.[choice] ?? "";
}

/** Picture answers stay within the current session and never update health self-reports. */
export interface MindCardAnswer {
  version: 2;
  images: (number | null)[];
  imageOrder: number[];
  completedAt: string | null;
}
export function emptyMindCard(random: () => number = Math.random): MindCardAnswer {
  return { version: 2, images: MIND_IMAGES.map(() => null), imageOrder: drawMindImageOrder(random), completedAt: null };
}
export function imagesComplete(a: MindCardAnswer): boolean {
  if (!Array.isArray(a.imageOrder) || a.imageOrder.length !== MIND_TEST_IMAGE_COUNT || new Set(a.imageOrder).size !== MIND_TEST_IMAGE_COUNT) return false;
  if (!a.imageOrder.every(i => Number.isInteger(i) && i >= 0 && i < MIND_IMAGES.length)) return false;
  return Array.isArray(a.images) && a.images.length === MIND_IMAGES.length && MIND_IMAGES.every((image,i) => Number.isInteger(a.images[i]) && a.images[i]! >= 0 && a.images[i]! < image.choices.length);
}
export function completeMindCard(a: MindCardAnswer, now: Date): MindCardAnswer {
  return imagesComplete(a) ? { ...a, completedAt: now.toISOString() } : a;
}
