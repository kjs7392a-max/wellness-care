"use client";

import Village from "../village/Village";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { SOUND_PREF_KEY, SPACE_ROOMS, fitRoomVideo, parseSoundPref, setVolume, spaceRoom, toggleSound, type SoundPref, type SpaceId, type SpaceRoom } from "./space";
import { sx } from "./sx";
import { createRoomPlayback, createRoomPlaylist, playlistStart, type RoomPlayback, type RoomPlaylist } from "./room-playback";
import { createMeditationGuide, pickKoreanVoice, type MeditationGuide } from "./meditation-voice";
import { spaceRealtimeReady } from "./space-config";
import type { SpaceWho } from "./space-realtime";
import { AvatarImg, AvatarPicker, loadProfileLocal, ProfileEditor, saveProfileLocal, TogetherLayer } from "./SpaceTogether";
import { loadMyProfile, type SpaceProfile } from "./space-realtime";
import { avatarOf, type AvatarId } from "./space-avatars";

/**
 * 마음 쉼터(2026-11-08) — 케어 탭 마음 박스의 「마음 쉼터」 줄이 연다.
 * 고르는 화면(불당·교회·성당·명상룸) → 공간 하나 = 영상이 화면 가득 반복 재생.
 * - 불당·교회·성당 = 소리 듣기를 눌러 별도 오디오 재생. 명상룸 = 싱잉볼 소리.
 * - 🚫 명상룸 영상엔 명상 안내 자막이 이미 있다 — 이 화면에 안내 글을 얹지 말 것(머리줄엔 공간 이름만).
 * - 영상 자리·크기는 space.ts `fitRoomVideo`(주요 인물·십자가·불상·자막이 머리줄 아래에 다 보이게). 남는 띠는 흐린 포스터.
 * - 명상룸 음성 안내(2026-11-19 사용자 지시): 자막 세 줄을 기기 내장 한국어 음성으로 잔잔하게 — 들어올 때 한 바퀴 한 번,
 *   머리줄 음성 단추로 다시 듣기·멈추기. 소리를 끄면 읽지 않는다. 말·시점·끝 시각에 맞춘 속도·쉼·목소리 고르기는
 *   meditation-voice.ts(순수·테스트). 명상룸 영상은 30초(자막 한 장 10초 ×3).
 * - 함께 머무는 사람(2026-11-20 사용자 지시): 캐릭터를 고르면 같은 공간에 있는 사람끼리 서로 보이고 단체·1:1 대화.
 *   계정 없이 둘러보기여도 된다. 화면은 SpaceTogether.tsx · 연결은 space-realtime.ts · 연결 정보(space-config)가 없으면 안 나온다.
 */

/** 머리줄(‹·이름·소리 단추)이 덮는 위쪽 높이 — 지켜야 할 칸은 이 아래에 둔다. space.test.ts 의 INSET_TOP 과 같게. */
const HEADER_INSET = 100;
const BOTTOM_INSET = 8;

// ---- 소리 ----
// iOS 사파리는 video.volume 을 바꿀 수 없다(늘 1). 그런 기기에서만 Web Audio 의 GainNode 로 음량을 조절한다.
// AudioContext 는 사용자가 누른 그 순간에 만들고 깨워야 한다(안 그러면 잠든 채라 소리가 아예 안 난다) — 그래서 고르는 화면의 클릭에서 준비한다.
let audioCtx: AudioContext | null = null;
let volumeSettable: boolean | null = null;

function canSetVolume(): boolean {
  if (volumeSettable !== null) return volumeSettable;
  try {
    const a = document.createElement("audio");
    a.volume = 0.5;
    volumeSettable = Math.abs(a.volume - 0.5) < 0.01;
  } catch {
    volumeSettable = true;
  }
  return volumeSettable;
}

/** 사용자 클릭 안에서만 부른다. 음량을 직접 바꿀 수 있는 기기면 아무것도 안 한다. */
function primeAudio() {
  if (typeof window === "undefined" || canSetVolume()) return;
  const AC: typeof AudioContext | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  try {
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") void audioCtx.resume();
  } catch {
    audioCtx = null;
  }
}

// ---- 음성 안내(명상룸) ----
const speech = (): SpeechSynthesis | null =>
  typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

/**
 * iOS 사파리는 첫 speak() 가 사용자 클릭 안이어야 그 뒤 음성도 난다 — 클릭에서 빈 말 한 번.
 * ★iOS(=미디어 음량을 못 바꾸는 기기)에서만. 크롬은 빈 말 바로 뒤에 넣은 말을 삼킨다(2026-11-19 실측) — 크롬엔 필요도 없다.
 */
function primeSpeech() {
  const s = speech();
  if (!s || typeof SpeechSynthesisUtterance === "undefined" || canSetVolume()) return;
  try {
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    s.speak(u);
  } catch {
    /* 못 해도 자막은 그대로 보인다 */
  }
}

/** 한국어 목소리 — 목록이 늦게 오는 브라우저가 있어 voiceschanged 를 기다린다. undefined = 찾는 중 · null = 없음(읽지 않음). */
function useKoreanVoice(enabled: boolean): SpeechSynthesisVoice | null | undefined {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null | undefined>(undefined);
  useEffect(() => {
    const s = speech();
    if (!enabled || !s) { setVoice(null); return; }
    // 한 번 고르면 끝 — 크롬은 voiceschanged 를 여러 번 보내는데, 그때마다 바꾸면 읽던 안내가 끊긴다.
    let found = false;
    const read = (): boolean => {
      if (found) return true;
      const v = pickKoreanVoice(s.getVoices());
      if (!v) return false;
      found = true;
      setVoice(v);
      s.removeEventListener?.("voiceschanged", onChange);
      return true;
    };
    function onChange() { read(); }
    if (read()) return;
    s.addEventListener?.("voiceschanged", onChange);
    const timer = window.setTimeout(() => setVoice((v) => v ?? null), 2000);
    return () => { s.removeEventListener?.("voiceschanged", onChange); window.clearTimeout(timer); };
  }, [enabled]);
  return voice;
}

/** 목소리마다 잰 빠르기(음절/초) — 다음에 들어와도 첫 문장부터 끝 시각을 맞추게(meditation-voice `pace`). */
const PACE_KEY = "wellness-care:voice-pace:v1";
function loadPace(name: string): number | undefined {
  try {
    const o: unknown = JSON.parse(window.localStorage.getItem(PACE_KEY) ?? "{}");
    const v = o && typeof o === "object" ? (o as Record<string, unknown>)[name] : undefined;
    return typeof v === "number" && v > 1 && v < 20 ? v : undefined;
  } catch {
    return undefined;
  }
}
function savePace(name: string, pace: number) {
  try {
    const o: unknown = JSON.parse(window.localStorage.getItem(PACE_KEY) ?? "{}");
    const next = o && typeof o === "object" ? { ...(o as Record<string, unknown>) } : {};
    next[name] = Math.round(pace * 100) / 100;
    window.localStorage.setItem(PACE_KEY, JSON.stringify(next));
  } catch {
    /* 저장 못 해도 이번 방문엔 그대로 쓴다 */
  }
}

function loadPref(): SoundPref {
  try {
    return parseSoundPref(window.localStorage.getItem(SOUND_PREF_KEY));
  } catch {
    return parseSoundPref(null);
  }
}

function savePref(p: SoundPref) {
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, JSON.stringify(p));
  } catch {
    /* 저장 못 해도 이번 방문엔 그대로 쓴다 */
  }
}

const GUEST: SpaceWho = { guest: true, loginId: "" };
/** 마음 산책(2026-12-12 사용자 "마음쉼터에 만들어서 넣어") — 3D 장면은 들어갈 때만 불러온다(three.js 무게) · 앱 화면 틀 안에서 열고 문 앞에서 나가면 쉼터로 */
const WalkView = dynamic(() => import("./walk/WalkProto"), { ssr: false, loading: () => <div style={sx("position:fixed; inset:0; z-index:1500; display:flex; align-items:center; justify-content:center; background:#e4ece6; color:#5f7f6e; font-size:13px")}>마음정원을 준비하고 있어요…</div> });

export function SpaceSheet({ onClose, who = GUEST, mapFirst = true }: { onClose: () => void; who?: SpaceWho; mapFirst?: boolean }) {
  const [roomId, setRoomId] = useState<SpaceId | null>(null);
  const [listMode, setListMode] = useState(false);
  const [walking, setWalking] = useState(false);
  // 마음 산책은 AI 상담 챗봇 로봇 자리로 이동. 기존 쉼터에는 중복 노출하지 않는다.
  const walkOpen = false;
  const together = spaceRealtimeReady();
  // 함께 머물 나(캐릭터 + 내가 지은 이름 · 2026-11-20) — 진짜는 서버(space_profiles), 기기 사본으로 먼저 보여 주고 서버로 맞춘다
  const [profile, setProfile] = useState<SpaceProfile | null>(() => (typeof window !== "undefined" ? loadProfileLocal(who) : null));
  const [changing, setChanging] = useState(false);
  useEffect(() => {
    if (!together) return;
    let off = false;
    loadMyProfile(who).then((p) => {
      if (off) return;
      setProfile(p); // 서버에 없으면(처음 · 지운 뒤) 다시 짓게
      saveProfileLocal(who, p);
    }).catch(() => { /* 연결이 안 되면 기기 사본 그대로 */ });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [together, who.guest, who.loginId]);
  const saved = (p: SpaceProfile) => { setProfile(p); saveProfileLocal(who, p); setChanging(false); };
  const chooseLocalAvatar = (id: AvatarId) => {
    // 실시간 연결이 없어도 캐릭터는 기기에 저장해 다음 입장에 유지한다.
    const p: SpaceProfile = { uid: profile?.uid ?? (who.guest ? "local-guest" : `local-${who.loginId}`), nickname: profile?.nickname ?? avatarOf(id)?.name ?? "나", avatar: id, updatedAt: Date.now() };
    saved(p);
  };
  // The village keeps its renderer mounted for walking through buildings and sitting in place.
  // 마음 산책(2026-12-12 사용자 "마음쉼터에서 오늘 한 걸 새로운 메뉴로 해서 추가해") — 마을 아래 메뉴·목록 카드에서 연다.
  // 마을 위에 화면 가득 띄우고(마을은 멈춰 둔 채 그대로) 문 앞에서 나가면 마을로 돌아온다.
  const startWalk = () => { primeSpeech(); setWalking(true); };
  const walkLayer = walking ? <WalkView initialMe={profile?.avatar ?? "haneul"} onExit={() => setWalking(false)} /> : null; // 마을과 같은 내 캐릭터
  const enter = (r: SpaceRoom) => {
    if (r.sound) primeAudio();
    if (r.voiceGuide) primeSpeech();
    setRoomId(r.id);
  };
  if (mapFirst && !listMode) return (
    <div data-space-village style={sx("position:fixed; inset:0; z-index:1500; background:#70838b")}>
      <Village onClose={onClose} onList={() => setListMode(true)} avatarId={profile?.avatar ?? "haneul"} active={!changing && !walking} onProfile={() => setChanging(true)} onWalk={walkOpen ? startWalk : undefined} />
      {changing && <div role="dialog" aria-modal="true" aria-label="마을 캐릭터 고르기" style={sx("position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:min(360px,calc(100% - 32px)); max-height:85dvh; overflow:auto; padding:22px; border-radius:22px; background:#faf7ed; box-shadow:0 12px 80px #20372b66")}>
        {together
          ? <ProfileEditor who={who} initial={profile} onSaved={saved} onCancel={() => setChanging(false)} />
          : <div style={sx("display:flex; flex-direction:column; gap:16px")}>
              <div style={sx("font-size:16px; font-weight:800; color:#3f5a4c")}>내 캐릭터 선택</div>
              <AvatarPicker value={profile?.avatar ?? null} onPick={chooseLocalAvatar} />
              <button type="button" onClick={() => setChanging(false)} style={sx("cursor:pointer; border:0; border-radius:12px; padding:12px; background:#e2e8d8; color:#3f5a4c; font-weight:700")}>닫기</button>
            </div>}
      </div>}
      {walkLayer}
    </div>
  );
  if (walkLayer) return walkLayer;
  if (roomId) return <RoomView key={roomId} room={spaceRoom(roomId)} onBack={() => setRoomId(null)} together={together ? { who, profile, onProfile: saved } : null} />;
  const mine = avatarOf(profile?.avatar);



  return (
    <div data-space-sheet style={sx("position:absolute; inset:0; background:linear-gradient(175deg,#f6f2fc 0%,#f0f7fb 100%); display:flex; flex-direction:column; animation:wFade 0.2s ease-out")}>
      <div style={sx("flex:none; display:flex; align-items:center; gap:11px; padding:48px 16px 14px; background:#fff; border-bottom:1px solid #d9d2ec")}>
        <div onClick={onClose} style={sx("cursor:pointer; flex:none; display:flex; align-items:center; justify-content:center; width:40px; height:40px; margin:-8px 0 -8px -12px; font-size:34px; line-height:1; font-weight:800; -webkit-text-stroke:1.2px #4f4390; color:#4f4390")}>‹</div>
        {mapFirst && listMode && <button type="button" onClick={() => setListMode(false)} style={sx("border:0; border-radius:20px; padding:8px 12px; background:#e2e8d8; color:#49624b; font-size:11px; cursor:pointer")}>마을 지도</button>}
        <div style={sx("flex:1; min-width:0; display:flex; flex-direction:column; gap:2px")}>
          <div style={sx("font-size:15px; font-weight:700; color:#2d5c6e")}>🌿 마음정원</div>
          <div style={sx("font-size:11px; color:#8ba8b3")}>불당 · 교회 · 성당 · 명상룸{walkOpen ? " · 마음정원" : ""}</div>
        </div>
      </div>
      <div style={sx("flex:1; min-height:0; overflow-y:auto; display:flex; flex-direction:column; gap:14px; padding:20px 20px 28px")}>
        {together && (
          <div data-space-together-choose style={sx("display:flex; flex-direction:column; gap:10px; padding:14px 14px 12px; border-radius:18px; background:#fff; border:1.5px solid #d9d2ec")}>
            {mine && !changing ? (
              <div style={sx("display:flex; align-items:center; gap:12px")}>
                <AvatarImg id={mine.id} size={44} />
                <div style={sx("flex:1; min-width:0; display:flex; flex-direction:column; gap:2px")}>
                  <div data-space-my-profile style={sx("font-size:14px; font-weight:800; color:#4a3f80")}>{profile?.nickname}(으)로 함께 머물러요</div>
                  <div style={sx("font-size:11.5px; color:#8ba8b3; line-height:1.5")}>같은 공간에 있는 사람들이 서로 보이고 대화할 수 있어요.</div>
                </div>
                <button type="button" onClick={() => setChanging(true)} style={sx("flex:none; cursor:pointer; padding:7px 12px; border-radius:999px; border:1.5px solid #cfc5ea; background:#fff; color:#4a3f80; font-size:12px; font-weight:700")}>바꾸기</button>
              </div>
            ) : (
              <>
                <div style={sx("font-size:14px; font-weight:800; color:#4a3f80")}>{profile ? "캐릭터와 이름 바꾸기" : "함께 머물 캐릭터를 고르고 이름을 지어 주세요"}</div>
                <div style={sx("font-size:11.5px; color:#8ba8b3; line-height:1.55")}>같은 공간에 들어온 사람끼리 캐릭터가 보이고 대화할 수 있어요. 실명 대신 내가 지은 이름만 보여요.</div>
                <ProfileEditor who={who} initial={profile} onSaved={saved} onCancel={profile ? () => setChanging(false) : undefined} />
              </>
            )}
          </div>
        )}
        <div style={sx("text-align:center; font-size:13.5px; color:#6b8c9a; line-height:1.6; text-wrap:pretty")}>머물고 싶은 곳을 골라 주세요.</div>
        {walkOpen && (
          <div data-space-walk role="button" tabIndex={0} onClick={startWalk} onKeyDown={(e) => { if (e.key === "Enter") startWalk(); }}
            style={sx("flex:none; cursor:pointer; position:relative; display:flex; flex-direction:column; border-radius:18px; overflow:hidden; border:1.5px solid #b9d6c4; background:#fff; box-shadow:0 4px 12px rgba(80,140,100,0.12)")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/wellness/images/walk-poster.jpg" alt="" style={sx("display:block; width:100%; aspect-ratio:16/10; object-fit:cover; background:#cfe3d4")} />
            <span style={sx("position:absolute; top:10px; left:10px; padding:3px 9px; border-radius:999px; background:rgba(255,255,255,0.92); color:#4d7a5e; font-size:11px; font-weight:800")}>시험판</span>
            <div style={sx("display:flex; flex-direction:column; gap:2px; padding:10px 12px 12px")}>
              <div style={sx("font-size:15px; font-weight:800; letter-spacing:-0.01em; color:#3f6e52")}>🌿 마음정원</div>
              <div style={sx("font-size:12px; font-weight:500; line-height:1.45; color:#6b8c7a")}>AI 상담사와 원하는 공간에서 편하게 이야기해요.</div>
            </div>
          </div>
        )}
        <div style={sx("display:grid; grid-template-columns:repeat(2, 1fr); gap:12px")}>
          {SPACE_ROOMS.map((r) => (
            <div key={r.id} data-space-room={r.id} onClick={() => enter(r)} style={sx("cursor:pointer; display:flex; flex-direction:column; border-radius:18px; overflow:hidden; border:1.5px solid #c4b8ec; background:#fff; box-shadow:0 4px 12px rgba(110,95,190,0.10)")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.poster} alt="" style={{ ...sx("display:block; width:100%; aspect-ratio:3/4; object-fit:cover; background:#1c2f38"), objectPosition: r.thumbPos }} />
              <div style={sx("display:flex; flex-direction:column; gap:2px; padding:10px 12px 12px")}>
                <div style={sx("font-size:15px; font-weight:800; letter-spacing:-0.01em; color:#4a3f80")}>{r.name}</div>
                <div style={sx("font-size:12px; font-weight:500; line-height:1.4; color:#6b8c9a")}>{r.hint}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RoomView({ room, onBack, together }: { room: SpaceRoom; onBack: () => void; together: { who: SpaceWho; profile: SpaceProfile | null; onProfile: (p: SpaceProfile) => void } | null }) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const ref = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playbackRef = useRef<RoomPlayback | null>(null);
  const playlistRef = useRef<RoomPlaylist | null>(null);
  const tracks = room.audio;
  // 처음 곡 — 20곡이라 들어올 때마다 다른 곡부터(2026-11-23) · audio 의 처음 src 와 재생 목록 시작을 같게 한 번만 정한다
  const [firstTrack] = useState(() => playlistStart(room.audio?.length ?? 0));
  const [trackIndex, setTrackIndex] = useState(firstTrack);
  const track = tracks?.[trackIndex] ?? tracks?.[0];
  const gainRef = useRef<GainNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const [audioFailed, setAudioFailed] = useState(false);
  const soundRequestRef = useRef(0);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [needTap, setNeedTap] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pref, setPref] = useState<SoundPref>(() => room.audio ? { ...loadPref(), on: false } : room.sound ? loadPref() : { on: false, volume: 0 });
  // 음량 막대를 보일 수 있는가 — 직접 바꿀 수 있거나, Web Audio 로 이었을 때만.
  const [volumeOk, setVolumeOk] = useState(true);
  // 음성 안내(명상룸) — 들어올 때 한 바퀴 한 번. 영상 시간(timeupdate)에 맞춰 meditation-voice 가 읽는다.
  const voice = useKoreanVoice(!!room.voiceGuide);
  const guideRef = useRef<MeditationGuide | null>(null);
  const [guidePlaying, setGuidePlaying] = useState(false);
  const autoGuideRef = useRef(!!room.voiceGuide); // 이 방문에 아직 읽지 않았다
  const prefRef = useRef(pref);

  // 화면 크기 — 영상 자리는 이 크기로 정한다.
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const soundElement = () => room.audio ? audioRef.current : ref.current;
  const apply = (p: SoundPref) => {
    prefRef.current = p;
    guideRef.current?.setVolume(p.volume);
    if (!p.on) guideRef.current?.stop(); // 소리를 끄면 음성도 멈춘다
    const video = ref.current;
    if (video) video.muted = !room.sound || !p.on;
    const el = soundElement();
    if (!el) return;
    el.muted = !p.on;
    if (!room.audio && !room.sound) { el.muted = true; return; }
    if (gainRef.current) gainRef.current.gain.value = p.on ? p.volume : 0;
    else if (canSetVolume()) el.volume = p.volume;
  };

  /** 아직 안 읽었고 · 목소리가 있고 · 영상이 소리 켜고 재생 중이면 한 바퀴 시작. */
  const maybeAutoGuide = () => {
    const video = ref.current;
    const guide = guideRef.current;
    if (!autoGuideRef.current || !guide || !video || video.paused || !prefRef.current.on) return;
    autoGuideRef.current = false;
    guide.start(video.currentTime);
  };

  useEffect(() => {
    const s = speech();
    if (!room.voiceGuide || !voice || !s) return;
    const guide = createMeditationGuide<SpeechSynthesisUtterance>({
      synth: s,
      makeUtterance: (text) => new SpeechSynthesisUtterance(text),
      voice,
      onChange: setGuidePlaying,
      pace: loadPace(voice.name),
      onPace: (p) => savePace(voice.name, p),
    });
    guide.setVolume(prefRef.current.volume);
    guideRef.current = guide;
    maybeAutoGuide();
    return () => { guide.stop(); guideRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice]);

  useLayoutEffect(() => {
    const video = ref.current;
    if (!video) return;
    const playback = createRoomPlayback();
    playbackRef.current = playback;
    if (audioRef.current && tracks) {
      const sources = tracks.map((item) => item.src) as [string, ...string[]];
      playlistRef.current = createRoomPlaylist(audioRef.current, sources, playback, setTrackIndex, firstTrack);
    }
    // 외부 독경 스트림은 CORS를 보장하지 않으므로 Web Audio에 연결하지 않는다.
    // 음량 변경이 불가능한 기기는 기기 자체 음량으로 조절한다.
    if (room.sound && !canSetVolume() && audioCtx) {
      try {
        if (!sourceRef.current) sourceRef.current = audioCtx.createMediaElementSource(video);
        const gain = audioCtx.createGain();
        sourceRef.current.connect(gain).connect(audioCtx.destination);
        gainRef.current = gain;
      } catch { gainRef.current = null; }
    }
    setVolumeOk(canSetVolume() || !!gainRef.current);
    apply(pref);
    void playback.play(video).then(async (ok) => {
      if (!playback.active) return;
      if (!ok && room.sound && pref.on) {
        const off = { ...pref, on: false };
        setPref(off);
        apply(off);
        ok = await playback.play(video);
      }
      if (playback.active) setNeedTap(!ok);
    });
    // 오디오는 입장 시 재생하지 않는다. 이 방문의 버튼 클릭으로만 시작한다.
    const audio = audioRef.current;
    const source = sourceRef.current;
    const gain = gainRef.current;
    return () => {
      guideRef.current?.stop();
      playlistRef.current?.pause();
      playback.dispose();
      // 아직 play()를 부르지 않은 요소도 실제 노드를 잡아 정리한다.
      video.pause();
      audio?.pause();
      source?.disconnect();
      gain?.disconnect();
      gainRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (next: SoundPref) => {
    const request = ++soundRequestRef.current;
    if (audioCtx && audioCtx.state === "suspended") void audioCtx.resume();
    const wasOn = prefRef.current.on;
    setAudioFailed(false);
    setPref(next);
    savePref(next);
    apply(next);
    // 소리를 처음 켠 순간 — 아직 안 읽었으면 영상을 처음으로 돌려 세 줄을 처음부터 읽는다.
    if (room.voiceGuide && next.on && !wasOn) {
      primeSpeech();
      if (autoGuideRef.current && guideRef.current && ref.current) {
        try { ref.current.currentTime = 0; } catch { /* 준비 전 */ }
      }
      maybeAutoGuide();
    }
    const el = soundElement();
    const playback = playbackRef.current;
    if (!el || !playback) return;
    if (room.audio && !next.on) { playlistRef.current?.pause(); return; }
    if (next.on && (room.audio || el.paused)) void (room.audio ? playlistRef.current!.play() : playback.play(el)).then((ok) => {
      if (!playback.active || request !== soundRequestRef.current) return;
      if (room.audio && !ok) {
        playlistRef.current?.pause();
        setAudioFailed(true);
        const off = { ...next, on: false };
        setPref(off);
        apply(off);
      } else if (!room.audio) setNeedTap(!ok);
    });
  };

  /** 곡을 못 불러왔을 때 — 듣는 중이면 다음 곡으로(연달아 3곡 안 되면 그때 멈추고 알림) */
  const skipBroken = () => {
    const playback = playbackRef.current;
    const playlist = playlistRef.current;
    const stop = () => { playlist?.pause(); setAudioFailed(true); setPref((p) => ({ ...p, on: false })); };
    if (!playback?.active || !playlist) { stop(); return; }
    const request = ++soundRequestRef.current;
    void playlist.failed().then((ok) => {
      if (!playback.active || request !== soundRequestRef.current || ok) return;
      stop();
    });
  };

  const advanceTrack = (ended = false) => {
    const playback = playbackRef.current;
    const playlist = playlistRef.current;
    if (!playback?.active || !playlist) return;
    const request = ++soundRequestRef.current;
    setAudioFailed(false);
    void (ended ? playlist.ended() : playlist.next()).then((ok) => {
      if (!playback.active || request !== soundRequestRef.current || ok) return;
      playlist.pause();
      setAudioFailed(true);
      setPref((p) => ({ ...p, on: false }));
    });
  };

  const tapPlay = () => {
    const video = ref.current;
    const playback = playbackRef.current;
    if (!video || !playback) return;
    if (audioCtx && audioCtx.state === "suspended") void audioCtx.resume();
    void playback.play(video).then((ok) => { if (playback.active) setNeedTap(!ok); });
  };

  /** 음성 단추 — 읽는 중이면 멈추고, 아니면 영상을 처음으로 돌려 세 줄을 다시. */
  const toggleGuide = () => {
    const guide = guideRef.current;
    const video = ref.current;
    if (!guide || !video) return;
    if (guide.playing) { guide.stop(); return; }
    primeSpeech();
    autoGuideRef.current = false;
    try { video.currentTime = 0; } catch { /* 준비 전 */ }
    guide.start(0);
    if (video.paused) tapPlay();
  };

  const leave = () => { ++soundRequestRef.current; guideRef.current?.stop(); playlistRef.current?.pause(); playbackRef.current?.dispose(); onBack(); };

  const rect = fitRoomVideo(size.w, size.h, room.w, room.h, room.safe, HEADER_INSET, BOTTOM_INSET);
  const soundOn = (room.sound || !!room.audio) && pref.on;

  return (
    <div ref={boxRef} data-space-view={room.id} style={sx("position:absolute; inset:0; overflow:hidden; background:#0d1418; animation:wFade 0.25s ease-out")}>
      {/* 영상이 화면보다 작아 생기는 띠 — 같은 장면을 흐리게 깔아 빈 칸처럼 보이지 않게. */}
      <div aria-hidden style={{ ...sx("position:absolute; inset:-40px; background-size:cover; background-position:center; filter:blur(28px) brightness(0.55)"), backgroundImage: `url(${room.poster})` }} />
      {/* 크기를 재기 전에도 영상은 만들어 둔다(처음 재생이 이 요소를 잡아야 한다) — 잴 때까지만 숨김. */}
      <video
        ref={ref}
        src={room.src}
        poster={room.poster}
        loop
        playsInline
        preload="auto"
        muted={!room.sound}
        autoPlay={!room.sound}
        onError={() => setFailed(true)}
        onPlaying={maybeAutoGuide}
        onTimeUpdate={(e) => guideRef.current?.tick(e.currentTarget.currentTime)}
        style={{ ...sx("position:absolute; display:block; max-width:none"), left: rect.left, top: rect.top, width: rect.width, height: rect.height, visibility: size.w > 0 ? "visible" : "hidden" }}
      />
      {tracks && <audio data-space-audio ref={audioRef} src={tracks[firstTrack].src} preload="none" loop={tracks.length === 1}
        onEnded={() => advanceTrack(true)}
        onError={skipBroken} />}
      {/* 머리줄 — 공간 이름과 소리 조절. */}
      <div style={sx("position:absolute; left:0; right:0; top:0; padding:48px 16px 30px; display:flex; align-items:center; gap:11px; background:linear-gradient(180deg, rgba(8,14,20,0.62) 0%, rgba(8,14,20,0.30) 62%, rgba(8,14,20,0) 100%)")}>
        <div onClick={leave} aria-label="공간 고르기로 돌아가기" style={sx("cursor:pointer; flex:none; display:flex; align-items:center; justify-content:center; width:40px; height:40px; margin:-8px 0 -8px -12px; font-size:34px; line-height:1; font-weight:800; -webkit-text-stroke:1.2px #fff; color:#fff")}>‹</div>
        <div style={sx("flex:1; min-width:0; font-size:16px; font-weight:800; letter-spacing:-0.01em; color:#fff; text-shadow:0 1px 6px rgba(0,0,0,0.35)")}>{room.name}</div>
        {(room.sound || room.audio) && (
          <div data-space-sound style={sx("flex:none; display:flex; align-items:center; gap:8px; padding:5px 12px 5px 5px; border-radius:999px; background:rgba(255,255,255,0.16); border:1px solid rgba(255,255,255,0.3); -webkit-backdrop-filter:blur(8px); backdrop-filter:blur(8px)")}>
            <button
              type="button"
              data-space-sound-toggle
              aria-label={soundOn ? "소리 멈추기" : room.audio ? "소리 듣기" : "소리 켜기"}
              aria-pressed={soundOn}
              onClick={() => change(toggleSound(pref))}
              style={sx("cursor:pointer; flex:none; min-width:34px; height:34px; gap:5px; border-radius:999px; border:none; padding:0; display:flex; align-items:center; justify-content:center; background:rgba(255,255,255,0.92)")}
            >
              <SpeakerIcon on={soundOn} />
              {room.audio && <span style={sx("font-size:11px; font-weight:700; padding-right:8px; white-space:nowrap")}>{soundOn ? "소리 멈추기" : "소리 듣기"}</span>}
            </button>
            {/* 음성 안내 단추(명상룸 · 한국어 목소리가 있고 소리가 켜져 있을 때만) — 읽는 중이면 멈추기, 아니면 처음부터 다시. 🚫 안내 글을 화면에 띄우지 말 것. */}
            {room.voiceGuide && voice && soundOn && (
              <button
                type="button"
                data-space-voice-guide
                aria-label={guidePlaying ? "음성 안내 멈추기" : "음성 안내 다시 듣기"}
                title={guidePlaying ? "음성 안내 멈추기" : "음성 안내 다시 듣기"}
                aria-pressed={guidePlaying}
                onClick={toggleGuide}
                style={{ ...sx("cursor:pointer; flex:none; width:34px; height:34px; border-radius:999px; border:none; padding:0; display:flex; align-items:center; justify-content:center"), background: guidePlaying ? "#c9bdf5" : "rgba(255,255,255,0.92)" }}
              >
                <VoiceIcon />
              </button>
            )}
            {volumeOk && (
              <input
                type="range"
                data-space-volume
                disabled={!!room.audio && !soundOn}
                aria-label="음량"
                min={0}
                max={100}
                step={1}
                value={Math.round((soundOn ? pref.volume : 0) * 100)}
                onChange={(e) => change(setVolume(pref, Number(e.currentTarget.value) / 100))}
                style={sx("width:86px; accent-color:#c9bdf5; cursor:pointer")}
              />
            )}
          </div>
        )}
      </div>
      {/* 음악 줄 — 함께하기 중이면 장면 아래 「말풍선으로 한마디」 칸(SpaceTogether) 위로 올린다(2026-11-22) */}
      {track && <div data-space-track style={{ ...sx("position:absolute; left:16px; right:16px; color:#fff; font-size:11px; line-height:1.5; text-shadow:0 1px 4px #000"), bottom: together?.profile ? 70 : 18 }}>
        {audioFailed && <div role="alert" style={sx("padding:8px 10px; margin-bottom:8px; border-radius:10px; background:rgba(0,0,0,0.6)")}>소리를 불러오지 못했어요. 소리 듣기를 다시 눌러 주세요.</div>}
        {tracks && tracks.length > 1 && <div style={sx("display:flex; align-items:center; gap:10px; padding:7px 9px; margin-bottom:5px; border-radius:10px; background:rgba(0,0,0,0.48)")}>
          <span aria-live="polite" style={sx("flex:1")}>{trackIndex + 1} / {tracks.length} · {track.title}</span>
          <button type="button" onClick={() => advanceTrack()} aria-label="다음 곡" style={sx("flex:none; border:1px solid rgba(255,255,255,0.5); border-radius:999px; padding:5px 9px; background:rgba(255,255,255,0.16); color:#fff; cursor:pointer; font-size:11px")}>다음 곡 ›</button>
        </div>}
        <details key={track.src} style={sx("padding:6px 9px; border-radius:10px; background:rgba(0,0,0,0.48)")}>
          <summary style={sx("cursor:pointer")}>{track.title} · 음원 출처</summary>
          <div>{track.artist} · <a href={track.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#fff" }}>원본</a>
            {track.license && <> · <a href={track.license.url} target="_blank" rel="noopener noreferrer" style={{ color: "#fff" }}>{track.license.label}</a></>}
          </div>
        </details>
      </div>}
      {needTap && !failed && (
        <div onClick={tapPlay} style={sx("position:absolute; inset:0; display:flex; align-items:center; justify-content:center; background:rgba(10,18,24,0.28); cursor:pointer")}>
          <div style={sx("padding:14px 22px; border-radius:999px; background:rgba(255,255,255,0.92); color:#2d5c6e; font-size:14px; font-weight:700")}>▶ 탭해서 시작</div>
        </div>
      )}
      {failed && (
        <div style={sx("position:absolute; left:20px; right:20px; bottom:40px; padding:12px 14px; border-radius:14px; background:rgba(255,255,255,0.92); color:#2d5c6e; font-size:13px; line-height:1.5; text-align:center")}>영상을 불러오지 못했어요. 잠시 뒤 다시 들어와 주세요.</div>
      )}
      {/* 함께 머무는 사람(2026-11-20) — 머리줄 아래 알약 + 대화 시트. 이 화면이 사라지면 연결도 끊긴다(TogetherLayer). */}
      {together && <TogetherLayer who={together.who} room={room.id} profile={together.profile} onProfile={together.onProfile} rect={rect} />}
    </div>
  );
}

/** 말하는 사람 — 음성 안내 단추 */
function VoiceIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4a3f80" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="9" cy="8" r="3.4" fill="#4a3f80" />
      <path d="M2.8 20c0-3.4 2.8-6.1 6.2-6.1s6.2 2.7 6.2 6.1" />
      <path d="M17 6.2a4.2 4.2 0 0 1 0 5.6" />
      <path d="M19.6 3.8a7.6 7.6 0 0 1 0 10.4" />
    </svg>
  );
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4a3f80" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="#4a3f80" />
      {on ? (
        <>
          <path d="M16.5 8.5a5 5 0 0 1 0 7" />
          <path d="M19 6a8.5 8.5 0 0 1 0 12" />
        </>
      ) : (
        <>
          <path d="M16.5 9.5l5 5" />
          <path d="M21.5 9.5l-5 5" />
        </>
      )}
    </svg>
  );
}
