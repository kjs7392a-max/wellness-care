"use client";
/**
 * 마음 산책 0단계 그레이박스 화면(2026-12-12) — /walk (프리뷰 전용 · 운영에선 안 열린다: src/app/walk/page.tsx).
 * 흐름: 문 앞(내 모습 · 벨) → 문이 열림 → 갈림길(숲길) → 상담사 고르기(처음 한 번) → 상담사 등장 → 함께 걷기(튜토리얼) → 벤치에 앉아 대화 → 배웅 → 문 앞.
 * 대화는 「오늘, 어떤 하루였나요?」와 같은 /api/wellness/chat · 위험 판정(riskLevel)을 먼저 본다.
 * 🚫 저장 없음(시험판) — 대화·조약돌은 이 화면 안에서만. 닫으면 사라진다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { sx } from "../sx";
import { RISK_REPLY, riskLevel } from "../risk";
import { REPLY_UNAVAILABLE, normalizeReply } from "../short-reply";
import { HISTORY_LIMIT, type Turn } from "../chat-store";
import { AVATARS, avatarOf, avatarSvgSrc, figureSrc, type AvatarId } from "../space-avatars";
import { renderWalkPortraits } from "./walk-portraits";
import {
  BACKGROUNDS, CLOSING_LINE, HAIR_SWATCHES, REVISIT_WALK, SIT_LINE, TOP_SWATCHES, TUTORIAL, nearLine,
  afterChoose, canGo, characterOf, counselorChoices, greeting, lineMs, nameOf,
  WALK_AGES, WALK_HAIR_STYLES, type BackgroundId, type LookColors, type Swatch, type WalkPhase,
  LISTEN_HINT, LISTEN_NOD_MS, LISTEN_PAUSE_MS, backchannel, joinPending,
} from "./walk-flow";
import { createWalkStage, type WalkHeads, type WalkStage } from "./walk-stage";
import { pickCounselorVoice } from "./walk-voice";

const INK = "#2f4a3e";
const FADE_MS = 450;

/** 딩동 — 소리 파일 없이 */
function dingDong(ac: AudioContext) {
  const t0 = ac.currentTime;
  ([[660, 0], [523, 0.38]] as const).forEach(([f, d]) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + d);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.95);
    o.connect(g).connect(ac.destination); o.start(t0 + d); o.stop(t0 + d + 1);
  });
}
/** 배경 소리 — 숲·꽃밭 = 바람 · 바닷가 = 파도(크게 밀려왔다 빠짐) · 밤 모닥불 = 장작 타는 소리 + 낮은 바람 */
function startAmbience(ac: AudioContext, kind: BackgroundId): () => void {
  const stops: (() => void)[] = [];
  if (kind === "beach") stops.push(startNoise(ac, { lp: 650, gain: 0.07, lfo: 0.11, depth: 0.06 }));
  else stops.push(startWind(ac, kind === "campfire" ? 0.025 : 0.05));
  if (kind === "campfire") {
    let alive = true;
    const crack = () => {
      if (!alive) return;
      const len = Math.floor(ac.sampleRate * (0.01 + Math.random() * 0.03)), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource(), hp = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = b; hp.type = "highpass"; hp.frequency.value = 1200; g.gain.value = 0.05 + Math.random() * 0.08;
      src.connect(hp).connect(g).connect(ac.destination); src.start();
      window.setTimeout(crack, 70 + Math.random() * 420);
    };
    crack(); stops.push(() => { alive = false; });
    stops.push(startNoise(ac, { lp: 300, gain: 0.03, lfo: 0.4, depth: 0.01 }));
  }
  return () => stops.forEach((f) => f());
}
function startNoise(ac: AudioContext, o: { lp: number; gain: number; lfo: number; depth: number }): () => void {
  const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = o.lp;
  const g = ac.createGain(); g.gain.value = o.gain;
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = o.lfo; lg.gain.value = o.depth;
  lfo.connect(lg).connect(g.gain); src.connect(lp).connect(g).connect(ac.destination); src.start(); lfo.start();
  return () => { try { src.stop(); lfo.stop(); } catch { /* 이미 멈춤 */ } };
}
/** 숲 바람 소리(걸러 낸 잡음 · 천천히 커졌다 작아진다) */
function startWind(ac: AudioContext, gain = 0.05): () => void {
  const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520;
  const g = ac.createGain(); g.gain.value = gain;
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.09; lg.gain.value = gain / 2;
  lfo.connect(lg).connect(g.gain);
  src.connect(lp).connect(g).connect(ac.destination);
  src.start(); lfo.start();
  return () => { try { src.stop(); lfo.stop(); } catch { /* 이미 멈춤 */ } };
}

/** embedded = 앱(마음 쉼터) 안에 띄울 때 — 앱 화면 틀을 채우고, 문 앞에서 나가면 onExit(마음 쉼터로) */
export default function WalkProto({ onExit, embedded = false, initialMe, pilot2D = false, characterScale = 1, fastConsult = false }: { onExit?: () => void; embedded?: boolean; /** 마음 쉼터에서 고른 내 캐릭터 */ initialMe?: AvatarId | null; /** 테스트 전용 2.5D 캐릭터 */ pilot2D?: boolean; /** 시험판에서만 바꿀 전신 크기 */ characterScale?: number; /** 별도 시험판의 즉시 상담 흐름 */ fastConsult?: boolean } = {}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<WalkStage | null>(null);
  const coBubble = useRef<HTMLDivElement | null>(null);
  const meBubble = useRef<HTMLDivElement | null>(null);
  const meArtRef = useRef<HTMLImageElement | null>(null);
  const counselorArtRef = useRef<HTMLImageElement | null>(null);

  const [phase, setPhaseRaw] = useState<WalkPhase>("door");
  const phaseRef = useRef<WalkPhase>("door");
  const go = useCallback((to: WalkPhase) => {
    if (!canGo(phaseRef.current, to)) return false;
    phaseRef.current = to; setPhaseRaw(to); return true;
  }, []);

  const [me, setMe] = useState<AvatarId>(() => (initialMe && avatarOf(initialMe) ? initialMe : AVATARS[Math.floor(Math.random() * AVATARS.length)].id));
  const [walkPortraits, setWalkPortraits] = useState<Partial<Record<AvatarId, string>>>({});
  const [colors, setColors] = useState<LookColors>({ hair: null, top: null, age: 30, style: "default" });
  useEffect(() => { setWalkPortraits(renderWalkPortraits(colors)); }, [colors]);
  const colorsRef = useRef(colors); colorsRef.current = colors;
  const [counselor, setCounselor] = useState<AvatarId | null>(null);
  const [bg, setBg] = useState<BackgroundId | null>(null);
  const [visits, setVisits] = useState(0);
  const [coLine, setCoLine] = useState<string | null>(null);
  const [meLine, setMeLine] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const typingRef = useRef(false); typingRef.current = typing;
  // 듣는 쪽 상담 — 말이 끝나도 잠시 기다렸다가 모인 말을 한 번에(walk-flow LISTEN_*)
  const pendingRef = useRef<string[]>([]);
  const flushTimer = useRef<number | null>(null);
  const bcCount = useRef(0);
  const [waitingMore, setWaitingMore] = useState(false);
  const [risk, setRisk] = useState(false);
  const [metDone, setMetDone] = useState(false);
  const [flash, setFlash] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [sound, setSound] = useState(true);
  const [text, setText] = useState("");
  const textRef = useRef(text); textRef.current = text;
  /** 이 주소(프리뷰)에 AI 연결 키가 없어 서버가 fallback 을 돌려줌 — 숨기지 않고 알린다 */
  const [noAi, setNoAi] = useState(false);
  const history = useRef<Turn[]>([]);

  // ---- 소리·목소리 ----
  const acRef = useRef<AudioContext | null>(null);
  const windStop = useRef<(() => void) | null>(null);
  const soundRef = useRef(sound); soundRef.current = sound;
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const counselorRef = useRef<AvatarId | null>(counselor); counselorRef.current = counselor;
  useEffect(() => {
    const s = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!s) return;
    const read = () => { voicesRef.current = s.getVoices(); };
    read(); s.addEventListener?.("voiceschanged", read);
    return () => s.removeEventListener?.("voiceschanged", read);
  }, []);
  const audio = () => {
    if (!acRef.current) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) acRef.current = new AC();
    }
    void acRef.current?.resume();
    return acRef.current;
  };
  const speak = useCallback((line: string) => {
    const s = window.speechSynthesis;
    if (!soundRef.current || !s || typeof SpeechSynthesisUtterance === "undefined") return;
    try {
      s.cancel();
      const u = new SpeechSynthesisUtterance(line);
      // 상담사 성별·나이에 맞는 목소리(남성 상담사 = 기기의 남성 목소리 · 없으면 낮게) — walk-voice.ts
      const a = avatarOf(counselorRef.current);
      const p = pickCounselorVoice(voicesRef.current.length ? voicesRef.current : s.getVoices(), { gender: a?.gender ?? "f", age: a?.age ?? 30 });
      u.lang = "ko-KR"; if (p.voice) u.voice = p.voice;
      u.pitch = p.pitch; u.rate = p.rate;
      s.speak(u);
    } catch { /* 못 읽어도 말풍선은 보인다 */ }
  }, []);
  const wind = (on: boolean) => {
    windStop.current?.(); windStop.current = null;
    const kind = stageRef.current?.world() ?? "forest";
    if (on && soundRef.current) { const ac = audio(); if (ac) windStop.current = startAmbience(ac, kind); }
  };
  useEffect(() => {
    if (!sound) { windStop.current?.(); windStop.current = null; window.speechSynthesis?.cancel(); }
    else if (!["door", "opening"].includes(phaseRef.current)) wind(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sound]);

  // ---- 상담사 말 줄 세우기(걷는 동안은 차례로, 다 읽으면 사라진다) ----
  const queue = useRef<string[]>([]);
  const qTimer = useRef<number | null>(null);
  const say = useCallback((line: string) => {
    setCoLine(line); speak(line);
    stageRef.current?.talk(Math.min(lineMs(line), [...line].length * 90)); // 말하는 동안 입이 움직인다
  }, [speak]);
  const runQueue = useCallback(() => {
    if (qTimer.current) window.clearTimeout(qTimer.current);
    const next = queue.current.shift();
    if (next === undefined) { qTimer.current = null; setCoLine(null); return; }
    say(next);
    qTimer.current = window.setTimeout(runQueue, lineMs(next));
  }, [say]);
  const enqueue = useCallback((lines: readonly string[]) => {
    const idle = qTimer.current === null;
    queue.current.push(...lines);
    if (idle) runQueue();
  }, [runQueue]);
  const clearQueue = () => { queue.current = []; if (qTimer.current) window.clearTimeout(qTimer.current); qTimer.current = null; };

  // ---- 장면 ----
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const place = (el: HTMLDivElement | null, p: WalkHeads["me"]) => {
      if (!el) return;
      if (!p) { el.style.visibility = "hidden"; return; }
      el.style.visibility = "visible";
      el.style.transform = `translate(calc(${p.x.toFixed(1)}px - 50%), calc(${p.y.toFixed(1)}px - 100%))`;
    };
    const placeFigure = (el: HTMLImageElement | null, ground: WalkHeads["meFoot"], head: WalkHeads["me"]) => {
      if (!el) return;
      if (!ground || !head || !Number.isFinite(ground.x) || !Number.isFinite(ground.y)) {
        el.style.visibility = "hidden";
        return;
      }
      const height = Math.max(55, Math.min(210, (ground.y - head.y) * 1.08));
      el.style.visibility = "visible";
      el.style.height = height.toFixed(1) + "px";
      el.style.width = (height * 100 / 150).toFixed(1) + "px";
      el.style.left = ground.x.toFixed(1) + "px";
      el.style.top = ground.y.toFixed(1) + "px";
    };
    const speed = Number(new URLSearchParams(window.location.search).get("speed")) || 1; // 시험용
    const stage = createWalkStage(canvas, (h) => {
      place(coBubble.current, h.counselor);
      place(meBubble.current, h.me);
      if (pilot2D) {
        placeFigure(meArtRef.current, h.meFoot, h.me);
        placeFigure(counselorArtRef.current, h.counselorFoot, h.counselor);
      }
    }, { timeScale: speed, illustrated: pilot2D, characterScale });
    stageRef.current = stage;
    stage.setMe(me, colorsRef.current);
    stage.toDoor();
    return () => { stage.dispose(); stageRef.current = null; clearQueue(); windStop.current?.(); window.speechSynthesis?.cancel(); void acRef.current?.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { stageRef.current?.setMe(me, colors); }, [me, colors]);

  const whiteOut = (mid: () => void) => new Promise<void>((done) => {
    setFlash(true);
    window.setTimeout(() => { mid(); setFlash(false); window.setTimeout(done, FADE_MS); }, FADE_MS + 80);
  });

  const backToDoor = (finished: boolean) => {
    recRef.current?.abort(); recRef.current = null; setListening(false); setMicNote(null);
    clearQueue(); setCoLine(null); setMeLine(null); setRisk(false); setTyping(false); setMetDone(false); setBg(null);
    pendingRef.current = []; if (flushTimer.current) window.clearTimeout(flushTimer.current); flushTimer.current = null; setWaitingMore(false);
    window.speechSynthesis?.cancel();
    wind(false);
    stageRef.current?.toDoor();
    phaseRef.current = "door"; setPhaseRaw("door");
    if (finished) setVisits((v) => v + 1);
  };

  const ringBell = async () => {
    if (!go("opening")) return;
    if (fastConsult) {
      stageRef.current?.toStart(); go("choose"); wind(true);
      return;
    }
    const ac = audio();
    if (ac && soundRef.current) dingDong(ac);
    // iOS: 첫 음성은 사용자 동작 안에서 — 빈 말로 열어 둔다
    try { if (soundRef.current) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; window.speechSynthesis?.speak(u); } } catch { /* 무시 */ }
    await stageRef.current?.openDoor();
    await whiteOut(() => { stageRef.current?.toStart(); go("choose"); wind(true); });
  };

  const startMeet = async (who: AvatarId) => {
    if (!go("meet")) return;
    setMetDone(false);
    await stageRef.current?.meet();
    if (phaseRef.current !== "meet") return; // 오는 사이 나갔다
    say(greeting(nameOf(who), visits > 0));
    setMetDone(true);
  };
  const openInstantConsult = (who: AvatarId) => {
    stageRef.current?.setCounselor(who);
    stageRef.current?.quickConsult();
    clearQueue(); setCoLine(null); setMeLine(null); setRisk(false);
    // 시험판 전용: 중간 연출과 튜토리얼을 생략하고 바로 대화 가능하게 만든다.
    phaseRef.current = "talk"; setPhaseRaw("talk");
    say(greeting(nameOf(who), visits > 0));
  };
  const walkOn = () => { void chooseRoad(); };
  const chooseRoad = async () => {
    if (!bg || phaseRef.current !== "choose") return;
    // 갈림길은 숲길에서 — 다른 배경을 고르면 흰빛 너머 그 배경으로
    if (bg !== stageRef.current?.world()) {
      if (fastConsult) { stageRef.current?.toStart(bg); wind(true); }
      else await whiteOut(() => { stageRef.current?.toStart(bg); wind(true); });
    }
    if (fastConsult && counselor) { openInstantConsult(counselor); return; }
    const next = afterChoose(counselor);
    if (next === "pick") { go("pick"); return; }
    await startMeet(counselor!);
  };
  const pick = async (who: AvatarId) => {
    setCounselor(who); counselorRef.current = who;
    if (fastConsult) { openInstantConsult(who); return; }
    stageRef.current?.setCounselor(who);
    phaseRef.current = "pick";
    await startMeet(who);
  };

  const startWalk = async () => {
    if (!go("walk")) return;
    setCoLine(null);
    if (!fastConsult) enqueue(visits > 0 ? REVISIT_WALK : TUTORIAL);
    await stageRef.current?.walk(() => enqueue([nearLine(stageRef.current?.world() ?? "forest")]));
    clearQueue(); setCoLine(null);
    if (!go("sit")) return;
    await stageRef.current?.sit();
    if (!go("talk")) return;
    say(SIT_LINE);
  };

  // ---- 말하기(브라우저 음성 인식 · ko-KR) — 누르면 듣고, 말을 마치면 그대로 보낸다 ----
  type Rec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void;
    onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
    onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
  const RecCtor = typeof window === "undefined" ? undefined
    : ((window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition);
  const recRef = useRef<Rec | null>(null);
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const listen = () => {
    if (!RecCtor || phaseRef.current !== "talk") return;
    if (recRef.current) { recRef.current.stop(); return; } // 한 번 더 누르면 멈추고 보낸다
    window.speechSynthesis?.cancel(); // 상담사 목소리를 듣고 받아 적지 않게
    const rec = new RecCtor();
    rec.lang = "ko-KR"; rec.interimResults = true; rec.continuous = false;
    let finalText = "", heard = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
      }
      heard = (finalText + interim).trim();
      if (heard) setMeLine(heard);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setMicNote("마이크 권한이 꺼져 있어요. 글로 써 주셔도 돼요.");
      else if (e.error !== "no-speech" && e.error !== "aborted") setMicNote("목소리를 잘 못 들었어요. 다시 눌러 말하거나 글로 써 주세요.");
    };
    rec.onend = () => {
      recRef.current = null; setListening(false);
      const t = (finalText || heard).trim();
      if (t) void sendText(t); else setMeLine(null);
    };
    recRef.current = rec; setListening(true); setMicNote(null); setMeLine(null);
    try { rec.start(); } catch { recRef.current = null; setListening(false); }
  };
  useEffect(() => () => { recRef.current?.abort(); }, []);

  const send = () => {
    const t = text.trim();
    if (!t || phaseRef.current !== "talk") return;
    setText(""); void sendText(t);
  };
  const clearFlush = () => { if (flushTimer.current) window.clearTimeout(flushTimer.current); flushTimer.current = null; };
  const armFlush = (ms: number) => { clearFlush(); flushTimer.current = window.setTimeout(tryFlush, ms); };
  /** 말이 멈췄으면 모인 말을 보낸다 — 아직 쓰는 중·말하는 중·답을 기다리는 중이면 조금 더 기다린다 */
  const tryFlush = () => {
    flushTimer.current = null;
    if (phaseRef.current !== "talk") return;
    if (typingRef.current || recRef.current || textRef.current.trim()) { armFlush(1500); return; }
    const msg = joinPending(pendingRef.current);
    pendingRef.current = []; setWaitingMore(false);
    if (msg) void ask(msg);
  };
  /** 한 마디 들었을 때 — 위험한 말은 바로 안내, 그 밖엔 끄덕이며 더 기다린다 */
  const sendText = async (t: string): Promise<boolean> => {
    if (!t || phaseRef.current !== "talk") return false;
    setRisk(false);
    if (riskLevel(t) === 2) {
      // 위험한 표현 — 기다리지 않고, 서버에 보내지 않고 바로 안내(「오늘, 어떤 하루였나요?」와 같은 문구)
      pendingRef.current = []; clearFlush(); setWaitingMore(false);
      setMeLine(t); setTyping(true);
      window.setTimeout(() => { setTyping(false); setMeLine(null); say(RISK_REPLY[0]); setRisk(true); }, 700);
      return true;
    }
    pendingRef.current.push(t);
    setMeLine(pendingRef.current.join(" "));
    stageRef.current?.nod("counselor"); // 들었다는 끄덕임
    if (!typingRef.current) { window.speechSynthesis?.cancel(); clearQueue(); setCoLine(backchannel(bcCount.current++)); } // 소리 없는 맞장구
    setWaitingMore(true);
    armFlush(LISTEN_PAUSE_MS);
    return true;
  };
  const ask = async (t: string) => {
    setTyping(true); typingRef.current = true; setCoLine(null); setMeLine(t);
    let reply = REPLY_UNAVAILABLE, isRisk = false;
    try {
      const r = await fetch("/api/wellness/chat", {
        method: "POST", headers: { "content-type": "application/json" },
        // mode "listen" = 듣는 쪽 상담(질문은 드물게 · 짧게 받아 주기)
        body: JSON.stringify({ message: t, history: history.current.slice(-HISTORY_LIMIT), character: characterOf(counselorRef.current ?? "noeul"), mode: "listen" }),
      });
      const j = (await r.json().catch(() => ({}))) as { reply?: unknown; risk?: boolean; fallback?: boolean };
      if (j.fallback) setNoAi(true);
      if (j.risk) isRisk = true;
      else if (r.ok && typeof j.reply === "string" && j.reply.trim()) {
        reply = normalizeReply(j.reply);
        history.current.push({ role: "me", text: t }, { role: "bot", text: reply });
      }
    } catch { /* 연결 안 됨 — 기본 문구 */ }
    typingRef.current = false; setTyping(false);
    if (phaseRef.current !== "talk") return;
    // 답을 기다리는 사이에 더 말했으면 그 말은 남겨 두고 이어서 듣는다
    setMeLine(pendingRef.current.length ? pendingRef.current.join(" ") : null);
    if (isRisk) { pendingRef.current = []; clearFlush(); setWaitingMore(false); say(RISK_REPLY[0]); setRisk(true); return; }
    say(reply);
    if (pendingRef.current.length) armFlush(Math.max(LISTEN_PAUSE_MS, lineMs(reply)));
  };
  // 쓰는 중·말하는 중·기다리는 중엔 상담사가 가만히 끄덕인다
  useEffect(() => {
    if (phase !== "talk" || !(text.trim() || listening || waitingMore)) return;
    const id = window.setInterval(() => stageRef.current?.nod("counselor"), LISTEN_NOD_MS);
    return () => window.clearInterval(id);
  }, [phase, text, listening, waitingMore]);
  useEffect(() => () => clearFlush(), []);

  const finish = async () => {
    if (!go("closing")) return;
    setRisk(false); setMeLine(null);
    say(CLOSING_LINE);
    await new Promise((r) => window.setTimeout(r, lineMs(CLOSING_LINE)));
    setCoLine(null);
    await stageRef.current?.standUp();
    await whiteOut(() => backToDoor(true));
  };

  const exit = () => {
    if (phaseRef.current === "door") { if (onExit) onExit(); else window.location.href = "/"; return; }
    setConfirmExit(true);
  };

  const btn = (strong: boolean) => sx(`cursor:pointer; border:none; border-radius:14px; padding:14px 16px; font-size:15px; font-weight:800; width:100%; ${strong ? "background:#5f8a6e; color:#fff;" : "background:#eef2ee; color:#4d6a5a;"}`);
  const card = sx("position:absolute; left:12px; right:12px; bottom:calc(14px + env(safe-area-inset-bottom)); z-index:4; padding:16px; border-radius:20px; background:rgba(255,255,255,0.94); box-shadow:0 8px 28px rgba(30,50,40,0.18); display:flex; flex-direction:column; gap:12px; animation:wRise 0.22s ease-out");
  const pill = sx("cursor:pointer; height:36px; padding:0 14px; border-radius:999px; border:1px solid rgba(255,255,255,0.7); background:rgba(255,255,255,0.78); -webkit-backdrop-filter:blur(8px); backdrop-filter:blur(8px); color:#3f5a4c; font-size:13px; font-weight:700; display:flex; align-items:center; gap:6px");

  return (
    <div data-walk-proto style={{ ...sx("inset:0; overflow:hidden; background:#e4ece6; touch-action:manipulation; user-select:none; -webkit-user-select:none"), position: embedded ? "absolute" : "fixed", zIndex: embedded ? 30 : 1500 }}>
      <canvas ref={canvasRef} style={sx("position:absolute; inset:0; width:100%; height:100%; display:block")} />
      {/* 2.5D 시험판: SVG 인물을 HTML 이미지로 직접 렌더한다.
          Three.js TextureLoader가 SVG를 읽지 못해도 화면에서 사라지지 않는다. */}
      {pilot2D && <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={meArtRef} src={figureSrc(me, phase === "walk" ? "walk" : phase === "talk" || phase === "sit" ? "pew" : "stand", "front")}
          alt="내 마음 산책 캐릭터" data-walk-pilot-figure="me"
          style={sx("position:absolute; left:50%; top:45%; height:120px; width:80px; transform:translate(-50%,-100%); object-fit:contain; pointer-events:none; z-index:2")} />
        {counselor && <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={counselorArtRef} src={figureSrc(counselor, phase === "walk" ? "walk" : phase === "talk" || phase === "sit" ? "pew" : "stand", "front")}
            alt="AI 마음 동행 캐릭터" data-walk-pilot-figure="counselor"
            style={sx("position:absolute; left:56%; top:42%; height:120px; width:80px; transform:translate(-50%,-100%); object-fit:contain; pointer-events:none; z-index:2")} />
        </>}
      </>}

      {/* 머리 위 말풍선 — 위치는 장면이 매 장면 옮긴다 */}
      <div ref={coBubble} data-walk-bubble="counselor" onClick={() => { if (phaseRef.current === "walk") runQueue(); }}
        style={{ ...sx("position:absolute; left:0; top:0; z-index:3; pointer-events:auto; max-width:min(250px, 70vw); width:max-content; padding:8px 12px; border-radius:14px; background:rgba(255,255,255,0.96); color:#34433b; font-size:14px; line-height:1.5; font-weight:600; box-shadow:0 4px 14px rgba(0,0,0,0.18); word-break:keep-all; overflow-wrap:anywhere; margin-top:-14px"), visibility: "hidden", display: coLine || typing ? "block" : "none" }}>
        {typing ? (
          <span aria-label="답을 쓰는 중" style={sx("display:flex; gap:4px; padding:4px 2px")}>
            {[0, 0.15, 0.3].map((d) => <span key={d} style={{ ...sx("width:6px; height:6px; border-radius:50%; background:#8aa596; animation:dotPulse 1.2s infinite"), animationDelay: `${d}s` }} />)}
          </span>
        ) : coLine}
      </div>
      <div ref={meBubble} data-walk-bubble="me"
        style={{ ...sx("position:absolute; left:0; top:0; z-index:3; pointer-events:none; max-width:min(210px, 62vw); width:max-content; padding:7px 11px; border-radius:14px; background:rgba(234,241,232,0.97); color:#34433b; font-size:13.5px; line-height:1.5; font-weight:600; box-shadow:0 4px 14px rgba(0,0,0,0.16); word-break:keep-all; overflow-wrap:anywhere; margin-top:-14px"), visibility: "hidden", display: meLine ? "block" : "none" }}>
        {meLine}
      </div>

      {/* 위 줄 */}
      <div style={sx("position:absolute; left:12px; right:12px; top:calc(12px + env(safe-area-inset-top)); z-index:5; display:flex; align-items:center; gap:8px")}>
        <button type="button" onClick={exit} style={pill}>‹ 나가기</button>
        <div style={sx("flex:1; text-align:center; font-size:12.5px; font-weight:800; color:#4d6a5a; text-shadow:0 1px 2px rgba(255,255,255,0.7)")}>마음 산책 · 시험판</div>
        <button type="button" onClick={() => { setSound((v) => !v); audio(); }} aria-pressed={sound} style={pill}>{sound ? "소리 켜짐" : "소리 꺼짐"}</button>
      </div>
      {phase === "talk" && (
        <button type="button" onClick={() => void finish()} style={{ ...pill, position: "absolute", right: 12, top: "calc(58px + env(safe-area-inset-top))", zIndex: 5 }}>마무리하기</button>
      )}

      {/* 문 앞: 내 모습 · 벨 */}
      {phase === "door" && (
        <div data-walk-door style={{ ...card, maxHeight: "calc(100dvh - 94px)", overflowY: "auto" }}>
          <div style={sx("display:flex; justify-content:space-between; align-items:baseline")}>
            <div style={sx(`font-size:15px; font-weight:800; color:${INK}`)}>거울 앞에서 내 모습을 골라요</div>
            {visits > 0 && <div style={sx("font-size:12px; color:#7a9488; font-weight:700")}>마음 조약돌 {visits}개</div>}
          </div>
          <div style={sx("display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px")}>
            {(pilot2D ? AVATARS.filter(a => a.id === "sol") : AVATARS).map((a) => {
              const on = a.id === me;
              return (
                <button key={a.id} type="button" onClick={() => setMe(a.id)} aria-pressed={on} aria-label={`내 모습 ${a.name} · ${a.hint}`}
                  style={{ ...sx("cursor:pointer; flex:1; min-width:0; display:flex; flex-direction:column; align-items:center; gap:3px; padding:5px 0; border-radius:12px; border:1.5px solid transparent; background:transparent"), borderColor: on ? "#5f8a6e" : "transparent", background: on ? "#eef5ef" : "transparent" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {(pilot2D ? avatarSvgSrc(a.id) : walkPortraits[a.id])
                     ? <img src={pilot2D ? avatarSvgSrc(a.id) : walkPortraits[a.id]} alt="" width={80} height={80} style={sx("width:80px; height:80px; max-width:100%; border-radius:50%; object-fit:cover")} />
                     : <span aria-hidden style={sx("width:80px; height:80px; max-width:100%; border-radius:50%; display:flex; align-items:center; justify-content:center; background:#dce8df; color:#496c57; font-weight:800")}>{a.name.slice(0,1)}</span>}
                  <span style={sx("font-size:11px; font-weight:700; color:#4d6a5a")}>{a.name}</span>
                </button>
              );
            })}
          </div>
          {!pilot2D && (<>
          <div style={sx("display:flex; flex-direction:column; gap:6px")}>
            <span style={sx("font-size:12px; font-weight:800; color:#4d6a5a")}>나이대</span>
            <div style={sx("display:grid; grid-template-columns:repeat(5,1fr); gap:5px")}>
              {WALK_AGES.map((age) => <button key={age} type="button" aria-pressed={colors.age === age} onClick={() => setColors(c => ({ ...c, age }))}
                style={{...sx("cursor:pointer; padding:9px 0; border-radius:10px; font-size:12px; font-weight:800"), background:colors.age === age ? "#5f8a6e" : "#edf3ee", color:colors.age === age ? "#fff" : "#456251", border:"1px solid #cbded0"}}>{age}대</button>)}
            </div>
          </div>
          <div style={sx("display:flex; flex-direction:column; gap:6px")}>
            <span style={sx("font-size:12px; font-weight:800; color:#4d6a5a")}>헤어스타일</span>
            <div style={sx("display:flex; gap:5px; flex-wrap:wrap")}>
              {WALK_HAIR_STYLES.map((h) => <button key={h.id} type="button" aria-pressed={(colors.style ?? "default") === h.id} onClick={() => setColors(c => ({ ...c, style:h.id }))}
                style={{...sx("cursor:pointer; padding:7px 10px; border-radius:999px; font-size:11px; font-weight:700"), background:(colors.style ?? "default") === h.id ? "#5f8a6e" : "#edf3ee", color:(colors.style ?? "default") === h.id ? "#fff" : "#456251", border:"1px solid #cbded0"}}>{h.label}</button>)}
            </div>
          </div>
          </>)}
          {!pilot2D && (<>
          <SwatchRow label="머리색" items={HAIR_SWATCHES} value={colors.hair} base={avatarOf(me)?.hair ?? "#3a2a22"} onPick={(id) => setColors((c) => ({ ...c, hair: id }))} />
          <SwatchRow label="옷 색" items={TOP_SWATCHES} value={colors.top} base={avatarOf(me)?.shirt ?? "#a9c2e8"} onPick={(id) => setColors((c) => ({ ...c, top: id }))} />
          </>)}
          {pilot2D && <div style={sx("font-size:12px; color:#506d60; line-height:1.6; text-align:center")}>40대 여성 캐릭터 1명 시험 중 · 얼굴과 산책 동작은 동일한 2D 원화입니다. 나이·헤어스타일 변경은 아직 적용하지 않았습니다.</div>}
          <button type="button" onClick={() => void ringBell()} style={btn(true)}>{fastConsult ? "시작하기" : "벨 누르기"}</button>
          <div style={sx("font-size:11.5px; color:#8aa596; text-align:center; line-height:1.5")}>시험판 — 흐름과 분위기를 보는 화면이에요. 대화와 꾸민 모습은 저장되지 않아요.</div>
        </div>
      )}

      {/* 갈림길 */}
      {phase === "choose" && (
        <div data-walk-choose style={card}>
          <div style={sx(`font-size:15px; font-weight:800; color:${INK}`)}>어느 길로 걸을까요?</div>
          <div style={sx("display:grid; grid-template-columns:1fr 1fr; gap:8px")}>
            {BACKGROUNDS.map((b) => {
              const on = bg === b.id;
              return (
                <button key={b.id} type="button" disabled={!b.ready} onClick={() => setBg(b.id)} aria-pressed={on}
                  style={{ ...sx("cursor:pointer; text-align:left; padding:10px 12px; border-radius:14px; border:1.5px solid #dde6df; background:#f7faf7; display:flex; flex-direction:column; gap:3px"), borderColor: on ? "#5f8a6e" : "#dde6df", background: on ? "#eef5ef" : "#f7faf7", opacity: b.ready ? 1 : 0.5, cursor: b.ready ? "pointer" : "default" }}>
                  <span style={sx(`font-size:14px; font-weight:800; color:${INK}`)}>{b.name}{!b.ready && <span style={sx("font-size:10.5px; font-weight:700; color:#8aa596; margin-left:6px")}>준비 중</span>}</span>
                  <span style={sx("font-size:11.5px; color:#7a9488; line-height:1.4")}>{b.mood}</span>
                </button>
              );
            })}
          </div>
          <button type="button" disabled={!bg} onClick={walkOn} style={{ ...btn(true), opacity: bg ? 1 : 0.45 }}>{fastConsult ? "이동하기" : "이 길로 걷기"}</button>
        </div>
      )}

      {/* 상담사 고르기(처음 한 번) */}
      {phase === "pick" && (
        <div data-walk-pick style={card}>
          <div style={sx(`font-size:15px; font-weight:800; color:${INK}`)}>누구와 걸을까요?</div>
          <div style={sx("font-size:12px; color:#7a9488; margin-top:-6px")}>한 번 고르면 다음에도 같은 분과 걸어요.</div>
          <div style={sx("display:grid; grid-template-columns:repeat(3, 1fr); gap:8px")}>
            {counselorChoices(me).map((id) => {
              const a = avatarOf(id)!;
              return (
                <button key={id} type="button" onClick={() => void pick(id)} aria-label={`${a.name} · ${a.hint}`}
                  style={sx("cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:4px; padding:8px 4px; border-radius:14px; border:1.5px solid #dde6df; background:#f7faf7")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {(pilot2D ? avatarSvgSrc(id) : walkPortraits[id])
                     ? <img src={pilot2D ? avatarSvgSrc(id) : walkPortraits[id]} alt="" width={84} height={84} style={sx("width:84px; height:84px; max-width:100%; border-radius:50%; object-fit:cover")} />
                     : <span aria-hidden style={sx("width:84px; height:84px; max-width:100%; border-radius:50%; display:flex; align-items:center; justify-content:center; background:#dce8df; color:#496c57; font-weight:800")}>{a.name.slice(0,1)}</span>}
                  <span style={sx(`font-size:13px; font-weight:800; color:${INK}`)}>{a.name}</span>
                  <span style={sx("font-size:10.5px; color:#8aa596")}>{a.hint}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!fastConsult && phase === "meet" && metDone && (
        <div style={{ ...card, padding: 12 }}>
          <button type="button" onClick={() => void startWalk()} style={btn(true)}>같이 걷기</button>
        </div>
      )}

      {/* 앉아서 대화 */}
      {phase === "talk" && (
        <div style={sx("position:absolute; left:12px; right:12px; bottom:calc(14px + env(safe-area-inset-bottom)); z-index:4; display:flex; flex-direction:column; gap:8px")}>
          {risk && (
            <div role="alert" style={sx("padding:12px 13px; border-radius:14px; background:#fdf2f0; border:1px solid #f5bfae; font-size:12.5px; color:#7a3b2e; line-height:1.6; white-space:pre-line")}>
              {RISK_REPLY[1]}
              <div style={sx("text-align:right; margin-top:4px")}><button type="button" onClick={() => setRisk(false)} style={sx("cursor:pointer; border:none; background:transparent; color:#a1614f; font-weight:700; font-size:12px")}>닫기</button></div>
            </div>
          )}
          {noAi && (
            <div role="status" style={sx("padding:8px 12px; border-radius:12px; background:rgba(255,255,255,0.92); border:1px solid #e3d9b8; font-size:12px; color:#7a6a3a; line-height:1.5")}>
              이 시험판 주소에는 AI 답 연결이 아직 없어 답이 오지 않아요. 흐름과 화면만 봐 주세요.
            </div>
          )}
          {waitingMore && !listening && !micNote && (
            <div role="status" style={sx("padding:8px 12px; border-radius:12px; background:rgba(255,255,255,0.92); border:1px solid #d5e0d8; font-size:12px; color:#4d6a5a; line-height:1.5")}>
              {LISTEN_HINT(nameOf(counselor ?? "noeul"))}
            </div>
          )}
          {(listening || micNote) && (
            <div role="status" style={sx("padding:8px 12px; border-radius:12px; background:rgba(255,255,255,0.92); border:1px solid #d5e0d8; font-size:12px; color:#4d6a5a; line-height:1.5")}>
              {listening ? "듣고 있어요 · 말을 마치면 잠시 뒤 저절로 보내요(브라우저 음성 인식)" : micNote}
            </div>
          )}
          <div style={sx("display:flex; gap:8px; align-items:center")}>
            {RecCtor && (
              <button type="button" onClick={listen} aria-pressed={listening} aria-label={listening ? "듣기 멈추고 보내기" : "말하기"}
                style={{ ...sx("flex:none; cursor:pointer; width:46px; height:46px; border-radius:50%; border:none; display:flex; align-items:center; justify-content:center; box-shadow:0 2px 8px rgba(0,0,0,0.15)"), background: listening ? "#e0806a" : "#5f8a6e", animation: listening ? "dotPulse 1.2s infinite" : undefined }}>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="#fff" /><path d="M6 11a6 6 0 0 0 12 0M12 17v4" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>
              </button>
            )}
            <input value={text} maxLength={1000} enterKeyHint="send" placeholder="천천히, 편하게 이야기하세요" aria-label="이야기 쓰기"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
              style={sx("flex:1; min-width:0; box-sizing:border-box; height:46px; padding:0 16px; border-radius:999px; border:1px solid #d5e0d8; background:rgba(255,255,255,0.95); color:#2f4a3e; font-size:16px; outline:none")} />
            <button type="button" onClick={() => void send()} disabled={!text.trim()} aria-label="보내기"
              style={{ ...sx("flex:none; cursor:pointer; width:46px; height:46px; border-radius:50%; border:none; display:flex; align-items:center; justify-content:center"), background: text.trim() ? "#5f8a6e" : "#b9c9be" }}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 19.5 5l-4.6 15-3.4-6.1L4 12.5Z" fill="#fff" /></svg>
            </button>
          </div>
        </div>
      )}

      {confirmExit && (
        <div style={sx("position:absolute; inset:0; z-index:8; display:flex; align-items:center; justify-content:center; background:rgba(20,30,25,0.35)")}>
          <div role="dialog" aria-label="나가기" style={sx("width:min(300px, 84vw); padding:18px; border-radius:18px; background:#fff; display:flex; flex-direction:column; gap:12px")}>
            <div style={sx(`font-size:15px; font-weight:800; color:${INK}; text-align:center`)}>오늘은 여기까지 할까요?</div>
            <div style={sx("display:flex; gap:8px")}>
              <button type="button" onClick={() => setConfirmExit(false)} style={btn(false)}>더 있을게요</button>
              <button type="button" onClick={() => { setConfirmExit(false); void whiteOut(() => backToDoor(false)); }} style={btn(true)}>나가기</button>
            </div>
          </div>
        </div>
      )}

      <div aria-hidden style={{ ...sx("position:absolute; inset:0; z-index:9; background:#fffef8; pointer-events:none"), opacity: flash ? 1 : 0, transition: `opacity ${FADE_MS}ms ease` }} />
    </div>
  );
}

/** 색 고르기 한 줄(내 모습 꾸미기) — 「기본」은 그 사람 원래 색 */
function SwatchRow({ label, items, value, base, onPick }: { label: string; items: readonly Swatch[]; value: string | null; base: string; onPick: (id: string | null) => void }) {
  return (
    <div data-walk-swatches style={sx("display:flex; align-items:center; gap:8px")}>
      <div style={sx(`flex:none; width:44px; font-size:12px; font-weight:800; color:${INK}`)}>{label}</div>
      <div style={sx("flex:1; display:flex; gap:7px; flex-wrap:wrap")}>
        {items.map((it) => {
          const on = it.id === value;
          return (
            <button key={it.name} type="button" onClick={() => onPick(it.id)} aria-pressed={on} aria-label={`${label} ${it.name}`} title={it.name}
              style={{ ...sx("cursor:pointer; width:26px; height:26px; border-radius:50%; padding:0; border:2px solid #fff"), background: it.id ?? base, boxShadow: on ? "0 0 0 2px #5f8a6e" : "0 0 0 1px #d5e0d8", position: "relative" }}>
              {it.id === null && <span aria-hidden style={sx("position:absolute; inset:-2px; border-radius:50%; border:1.5px dashed rgba(255,255,255,0.9)")} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
