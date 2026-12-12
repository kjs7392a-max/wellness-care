"use client";

import { useEffect, useRef, useState } from "react";
import { completeMindCard, emptyMindCard, MIND_TEST_IMAGE_COUNT, MIND_IMAGES, pictureDirecting, type MindCardAnswer } from "./mind-card";
import { mindReading, mindReadingTitle } from "./mind-reflection";
import styles from "./MindCard.module.css";

const RESULT_STEP = MIND_TEST_IMAGE_COUNT + 1;
const PROGRESS_STEPS = Array.from({ length: MIND_TEST_IMAGE_COUNT }, (_, i) => i + 1);

export function MindCard({ value, onChange, onComplete, onClose }: {
  value: MindCardAnswer;
  onChange: (answer: MindCardAnswer) => void;
  onComplete: (answer: MindCardAnswer) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState(value.completedAt ? RESULT_STEP : 1);
  const scroll = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
    if (step > 0) heading.current?.focus({ preventScroll: true });
  }, [step]);
  const imageIndex = value.imageOrder[step - 1];
  const image = step >= 1 && step <= MIND_TEST_IMAGE_COUNT ? MIND_IMAGES[imageIndex] : null;
  const reading = mindReading(value);
  const ready = !!image && Number.isInteger(value.images[imageIndex]) && value.images[imageIndex]! >= 0 && value.images[imageIndex]! < image.choices.length;
  function finish() {
    const completed = completeMindCard(value, new Date());
    if (!completed.completedAt) return;
    onComplete(completed);
    setStep(RESULT_STEP);
  }
  function restart() { onChange(emptyMindCard()); setStep(1); }
  return <section className={styles.sheet} aria-label="오늘의 마음카드">
    <header className={styles.header}>
      <button type="button" className={styles.back} aria-label={step > 1 && step < RESULT_STEP ? "이전 단계" : "테스트 선택으로 돌아가기"} onClick={() => step > 1 && step < RESULT_STEP ? setStep(step - 1) : onClose()}>‹</button>
      <div><strong>오늘의 마음카드</strong><span>그림으로 만나는 나의 하루</span></div>
      {step > 0 && step < RESULT_STEP && <button type="button" className={styles.textButton} onClick={onClose}>나가기</button>}
    </header>
    <div ref={scroll} className={styles.content}>
      {image && <>
        <div className={styles.progress} aria-label={`그림 탐색 ${step} / ${MIND_TEST_IMAGE_COUNT}`}>
          {PROGRESS_STEPS.map(n => <span key={n} className={n <= step ? styles.progressActive : ""}/>)}
        </div>
        <div className={styles.eyebrow}>그림 탐색 · {step} / {MIND_TEST_IMAGE_COUNT} · {image.title}</div>
        <h2 ref={heading} tabIndex={-1} className={styles.title}>{image.question}</h2>
        <p className={styles.description}>잠시 바라보고, 가장 가까운 답을 골라주세요.<br/>정답도, 좋은 답이나 나쁜 답도 없어요.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={image.id} className={styles.artwork} src={image.src} alt={image.alt}/>
        <div className={styles.choices} role="group" aria-label={image.question}>
          {image.choices.map((label, i) => <button type="button" key={label} aria-pressed={value.images[imageIndex] === i} className={styles.choice} onClick={() => {
            const images = [...value.images] as MindCardAnswer["images"];
            images[imageIndex] = i;
            onChange({ ...value, images, completedAt: null });
          }}>{label}</button>)}
        </div>
        {pictureDirecting(imageIndex, value.images[imageIndex]) && <div className={styles.choiceDirecting} role="status" aria-live="polite" aria-atomic="true"><strong>그림을 읽는 시선</strong><p>{pictureDirecting(imageIndex, value.images[imageIndex])}</p></div>}
        <p className={styles.caption}>무엇인지 맞히는 문제가 아니에요. 다른 모습이나 느낌을 골라도 괜찮아요.</p>
      </>}
      {step === RESULT_STEP && reading && <>
        <div className={styles.resultArt}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={MIND_IMAGES[value.imageOrder[0]].src} alt=""/>
          <span>나를 위한 마음 디렉팅</span>
        </div>
        <h2 ref={heading} tabIndex={-1} className={styles.resultTitle}>{mindReadingTitle(value)}</h2>
        <div className={styles.reflectionPart}><h3>지금 마음이 향하는 쪽</h3><p className={styles.reading}>{reading.interpretation}</p></div>
        <div className={styles.reflectionPart}><h3>오늘의 디렉팅</h3><p className={styles.reading}>{reading.directing}</p></div>
        <p className={styles.caption}>그림 선택을 바탕으로 한 가벼운 자기탐색이에요. 심리검사 결과는 아니며, 지금 나에게 맞는 부분만 참고해 주세요.</p>
        <button type="button" className={styles.textButton} onClick={restart}>처음부터 다시 해보기</button>
      </>}
    </div>
    <footer className={styles.footer}>
      {step === RESULT_STEP ? <button type="button" className={styles.secondary} onClick={onClose}>테스트 선택으로 돌아가기</button>
        : <button type="button" className={styles.primary} disabled={!ready} onClick={() => step === MIND_TEST_IMAGE_COUNT ? finish() : setStep(step + 1)}>{step === MIND_TEST_IMAGE_COUNT ? "나의 그림 이야기 보기" : "다음 그림 보기"}<span aria-hidden="true">→</span></button>}
    </footer>
  </section>;
}
