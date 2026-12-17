"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSubjects } from "@/lib/subject-context";
import { SafeHtml } from "@/components/safe-html";
import { htmlToPlainText } from "@/lib/safe-html";
import type { ListeningQuestion } from "@/lib/types";
import { shuffleArray } from "@/lib/shuffle";
import { Button } from "@/components/ui/button";
import { Pause, Play, RefreshCw, Volume2, ArrowLeft, Check, RotateCcw, Settings, Shuffle, Lightbulb, Maximize2, X, Keyboard, Minus, Plus, Undo2, SkipForward, Trophy } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { DropdownMenuCheckboxItem, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import { m, LazyMotion, MotionConfig, useAnimation, PanInfo, useMotionValue, useTransform, useReducedMotion } from "framer-motion";
import { StudyBody, StudyBottomBar, StudyScreen, StudyTips, StudyTopBar, hasStudyTips, isTypingTarget } from "@/components/study/study-ui";

// Animation features (including drag) load after the page is interactive.
const loadMotionFeatures = () => import("./flashcard-motion-features").then((mod) => mod.default);

// Stable empty list: a new [] on every render would re-run the queue effect forever.
const EMPTY_QUESTIONS: ListeningQuestion[] = [];

/** The visible face of the card: fills most of a phone screen, without pushing the buttons off it. */
const FACE_MIN_H = "min-h-[min(54vh,26rem)] md:min-h-[28rem]";

/** A swipe commits past this distance (px) or this speed (px/s). */
const SWIPE_DISTANCE = 110;
const SWIPE_VELOCITY = 550;

type CardAction = "know" | "learning" | "skip";

/** A light tap of the phone's vibration motor when a swipe commits. */
const buzz = (reduced: boolean | null) => {
  if (reduced) return;
  try {
    navigator.vibrate?.(12);
  } catch {
    // Not supported.
  }
};

interface ListeningPracticeProps {
  onBack: () => void;
  darkMode: boolean;
  onOpenMobileSidebar?: () => void;
}

export default function ListeningPractice({
  onBack,
  darkMode,
}: ListeningPracticeProps) {
  const t = useT();
  const { activeSubjectId, activeListeningSetId, getListeningSet, isSelectionReady } = useSubjects();
  const currentSet = getListeningSet(activeSubjectId, activeListeningSetId);

  const questions = currentSet?.questions || EMPTY_QUESTIONS;

  // Flashcard State
  const [queue, setQueue] = useState([...questions]);
  const [knownCount, setKnownCount] = useState(0);
  const [learningCount, setLearningCount] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [fullscreenImageSrc, setFullscreenImageSrc] = useState<string | null>(null);
  const [isTrackProgress, setIsTrackProgress] = useState(true);
  const [history, setHistory] = useState<{ card: ListeningQuestion, action: CardAction }[]>([]);
  // Changes for every new top card, so it mounts fresh.
  const [cardKey, setCardKey] = useState(0);
  const busyRef = useRef(false);
  const reducedMotion = useReducedMotion();
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Old Audio Settings State
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isShuffled, setIsShuffled] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [repeatDelay, setRepeatDelay] = useState(3);
  const [expandedText, setExpandedText] = useState<{title: string, content: string} | null>(null);

  const controls = useAnimation();
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const x = useMotionValue(0);
  // The card tilts with the drag, like a real card held at the bottom.
  const rotate = useTransform(x, [-260, 260], [-14, 14]);

  const knowOpacity = useTransform(x, [20, SWIPE_DISTANCE], [0, 1]);
  const learningOpacity = useTransform(x, [-20, -SWIPE_DISTANCE], [0, 1]);

  const borderColor = useTransform(
    x,
    [-100, 0, 100],
    [
      "rgba(249, 115, 22, 1)", // Orange
      darkMode ? "rgba(51, 65, 85, 1)" : "rgba(226, 232, 240, 1)", // Normal
      "rgba(34, 197, 94, 1)" // Green
    ]
  );

  const boxShadow = useTransform(
    x,
    [-100, 0, 100],
    [
      "0 0 40px rgba(249, 115, 22, 0.4)",
      darkMode ? "0 20px 40px -16px rgba(2, 6, 23, 0.6)" : "0 20px 40px -20px rgba(15, 23, 42, 0.18)",
      "0 0 40px rgba(34, 197, 94, 0.4)"
    ]
  );

  const currentCard = queue[0];

  // Shuffle effect
  useEffect(() => {
    if (isShuffled) {
      setQueue(shuffleArray(questions));
    } else {
      setQueue([...questions]);
    }
    setKnownCount(0);
    setLearningCount(0);
    setHistory([]);
  }, [isShuffled, questions]);

  const speak = useCallback((text: string, onEnd?: () => void) => {
    if (!("speechSynthesis" in window)) {
      if (onEnd) setTimeout(onEnd, 100);
      return;
    }

    window.speechSynthesis.cancel();
    // Cards may contain formatting tags: read only the text.
    const utterance = new SpeechSynthesisUtterance(htmlToPlainText(text));

    const hasKorean = /[ㄱ-힝]/ugi.test(text);
    utterance.lang = hasKorean ? "ko-KR" : "en-US";

    const voices = window.speechSynthesis.getVoices();
    if (hasKorean) {
      const koreanVoice = voices.find(v => v.lang.startsWith('ko'));
      if (koreanVoice) utterance.voice = koreanVoice;
    } else {
      const englishVoice = voices.find(v => v.lang.startsWith('en'));
      if (englishVoice) utterance.voice = englishVoice;
    }

    utterance.rate = playbackSpeed;
    if (onEnd) {
      utterance.onend = onEnd;
      utterance.onerror = onEnd;
    }
    window.speechSynthesis.speak(utterance);
  }, [playbackSpeed]);

  const handleManualSpeak = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent card flip
    if (currentCard) {
      speak(currentCard.q);
    }
  };

  const togglePlayPause = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsPlaying(!isPlaying);
  };

  // Auto-speak loop
  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    let isActive = true;

    const playLoop = () => {
      if (!isActive || !isPlaying || !autoSpeak || !currentCard) return;

      speak(currentCard.q, () => {
        if (!isActive || !isPlaying || !autoSpeak) return;
        timerRef.current = setTimeout(() => {
          if (!isActive || !isPlaying || !autoSpeak) return;
          playLoop();
        }, repeatDelay * 1000);
      });
    };

    if (isPlaying && autoSpeak && currentCard) {
      playLoop();
    } else {
      window.speechSynthesis.cancel();
    }

    return () => {
      isActive = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      window.speechSynthesis.cancel();
    };
  }, [isPlaying, autoSpeak, currentCard, repeatDelay, speak]);

  /** Flies the top card off screen; resolves when it's gone. */
  const flyOut = async (action: CardAction) => {
    const w = window.innerWidth;
    await controls.start(
      action === "skip"
        ? { y: -Math.max(500, window.innerHeight), opacity: 0, transition: { duration: 0.28, ease: [0.4, 0, 1, 1] } }
        : { x: (action === "know" ? 1 : -1) * (w + 200), opacity: 0, transition: { duration: 0.28, ease: [0.4, 0, 1, 1] } }
    );
    // The next card starts centred (it shares the drag value).
    x.set(0);
  };

  const handleGrade = async (action: "know" | "learning") => {
    if (!currentCard || queue.length === 0 || busyRef.current) return;
    busyRef.current = true;

    // Stop playing when moving to next
    window.speechSynthesis.cancel();
    buzz(reducedMotion);

    // Animate out
    await flyOut(action);

    // Update state
    if (isTrackProgress) {
      if (action === "know") {
        setKnownCount(prev => prev + 1);
      } else {
        setLearningCount(prev => prev + 1);
      }
    }

    setHistory(prev => [...prev, { card: currentCard, action }]);

    if (action === "learning" && isTrackProgress) {
      setQueue(prev => {
        const newQueue = [...prev];
        newQueue.shift();
        newQueue.push(currentCard);
        return newQueue;
      });
    } else {
      setQueue(prev => prev.slice(1));
    }

    setIsFlipped(false);
    setShowHint(false);
    setCardKey((k) => k + 1);
    busyRef.current = false;
  };

  /** Skip (Up key or button): the card goes to the back of the deck, ungraded. */
  const handleSkip = async () => {
    if (!currentCard || queue.length < 2 || busyRef.current) return;
    busyRef.current = true;
    window.speechSynthesis.cancel();
    buzz(reducedMotion);
    await flyOut("skip");
    setHistory(prev => [...prev, { card: currentCard, action: "skip" }]);
    setQueue(prev => [...prev.slice(1), prev[0]]);
    setIsFlipped(false);
    setShowHint(false);
    setCardKey((k) => k + 1);
    busyRef.current = false;
  };

  const handleUndo = () => {
    if (history.length === 0 || busyRef.current) return;

    window.speechSynthesis.cancel();
    const lastAction = history[history.length - 1];
    setHistory(prev => prev.slice(0, -1));
    setCardKey((k) => k + 1);

    if (lastAction.action === "skip") {
      // The skipped card is at the back: bring it to the front again.
      setQueue(prev => (prev.length ? [prev[prev.length - 1], ...prev.slice(0, -1)] : prev));
      setIsFlipped(false);
      setShowHint(false);
      return;
    }

    if (isTrackProgress) {
      if (lastAction.action === "know") {
        setKnownCount(prev => Math.max(0, prev - 1));
      } else {
        setLearningCount(prev => Math.max(0, prev - 1));
        setQueue(prev => {
          const newQueue = [...prev];
          newQueue.pop();
          return newQueue;
        });
      }
    }

    setQueue(prev => [lastAction.card, ...prev]);
    setIsFlipped(false);
    setShowHint(false);
  };

  const restartDeck = () => {
    setQueue([...questions]);
    setKnownCount(0);
    setLearningCount(0);
    setHistory([]);
    setIsFlipped(false);
    setCardKey((k) => k + 1);
  };

  // Each card's outcome this run: "learning" if it was ever marked still learning.
  const outcomes = new Map<ListeningQuestion, "know" | "learning">();
  for (const entry of history) {
    if (entry.action === "skip") continue;
    const before = outcomes.get(entry.card);
    outcomes.set(entry.card, before === "learning" ? "learning" : entry.action);
  }
  const missedCards = [...outcomes].filter(([, o]) => o === "learning").map(([card]) => card);
  const gotItCount = outcomes.size - missedCards.length;

  /** End of deck: go again with only the cards that needed practice. */
  const practiseMissed = () => {
    setQueue([...missedCards]);
    setKnownCount(0);
    setLearningCount(0);
    setHistory([]);
    setIsFlipped(false);
    setCardKey((k) => k + 1);
  };

  // A new top card is fully visible and centred.
  useEffect(() => {
    controls.set({ opacity: 1, y: 0 });
  }, [cardKey, controls]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (queue.length === 0 || isTypingTarget(e)) return;

      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped(prev => !prev);
      } else if (e.code === "ArrowLeft") {
        handleGrade("learning");
      } else if (e.code === "ArrowRight") {
        handleGrade("know");
      } else if (e.code === "ArrowUp") {
        e.preventDefault();
        handleSkip();
      } else if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        handleUndo();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, isFlipped, isTrackProgress, history]);

  // Commit on distance OR a quick flick; otherwise spring back to the middle.
  const handleDragEnd = (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const { offset, velocity } = info;
    if (offset.x > SWIPE_DISTANCE || (velocity.x > SWIPE_VELOCITY && offset.x > 30)) {
      handleGrade("know");
    } else if (offset.x < -SWIPE_DISTANCE || (velocity.x < -SWIPE_VELOCITY && offset.x < -30)) {
      handleGrade("learning");
    } else {
      controls.start({ x: 0, y: 0, opacity: 1, transition: { type: "spring", stiffness: 420, damping: 30 } });
    }
  };

  if (!questions || questions.length === 0) {
    // Don't flash "no data" while the saved selection is still being restored.
    if (!isSelectionReady) return null;
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
        <div className="max-w-sm text-center">
          <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
            <Volume2 className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mb-2 text-xl font-bold">{t("listeningPractice.emptyTitle")}</h2>
          <p className="mb-6 text-muted-foreground">{t("listeningPractice.emptyBody")}</p>
          <Button onClick={onBack} className="h-11 rounded-full px-6">{t("listeningPractice.returnToDashboard")}</Button>
        </div>
      </div>
    );
  }

  // Progress: share of the deck marked as known.
  const originalLength = questions.length;
  const progressPercentage = (knownCount / originalLength) * 100;

  const dragOverlays = (
    <>
      {/* Live feedback while dragging: a tint plus a stamp in the corner. */}
      <m.div
        className="pointer-events-none absolute inset-0 z-50 rounded-3xl bg-emerald-500/15"
        style={{ opacity: knowOpacity }}
        aria-hidden="true"
      >
        <span className="absolute top-5 left-5 flex -rotate-12 items-center gap-1.5 rounded-xl border-4 border-emerald-500 bg-card/90 px-3 py-1.5 text-xl font-black text-emerald-600 dark:text-emerald-400">
          <Check className="size-6" strokeWidth={3} /> {t("listeningPractice.know")}
        </span>
      </m.div>
      <m.div
        className="pointer-events-none absolute inset-0 z-50 rounded-3xl bg-orange-500/15"
        style={{ opacity: learningOpacity }}
        aria-hidden="true"
      >
        <span className="absolute top-5 right-5 flex rotate-12 items-center gap-1.5 rounded-xl border-4 border-orange-500 bg-card/90 px-3 py-1.5 text-xl font-black text-orange-600 dark:text-orange-400">
          <RotateCcw className="size-6" strokeWidth={3} /> {t("listeningPractice.stillLearning")}
        </span>
      </m.div>
    </>
  );

  const imageBlock = (src: string, className: string) => (
    <div className="relative mb-4 flex w-full shrink-0 justify-center">
      <img
        draggable={false}
        src={src}
        alt={t("listeningPractice.imageAlt")}
        className={`w-auto max-w-full rounded-2xl border object-contain shadow-sm select-none ${className}`}
      />
      <Button
        variant="secondary"
        size="icon"
        className="absolute top-2 right-2 rounded-full border-0 bg-black/55 text-white hover:bg-black/70"
        onClick={(e) => { e.stopPropagation(); setFullscreenImageSrc(src); }}
        aria-label={t("listeningPractice.viewImage")}
      >
        <Maximize2 className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );

  const menu = (
    <>
      <DropdownMenuCheckboxItem checked={isShuffled} onCheckedChange={() => setIsShuffled(!isShuffled)}>
        <Shuffle aria-hidden="true" /> {t("listeningPractice.shuffle")}
      </DropdownMenuCheckboxItem>
      <DropdownMenuCheckboxItem checked={isTrackProgress} onCheckedChange={(v) => setIsTrackProgress(!!v)}>
        <Check aria-hidden="true" /> {t("listeningPractice.trackProgress")}
      </DropdownMenuCheckboxItem>
      <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
        <Settings aria-hidden="true" /> {t("listeningPractice.settings")}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={handleUndo} disabled={history.length === 0}>
        <Undo2 aria-hidden="true" /> {t("listeningPractice.undo")}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={restartDeck}>
        <RotateCcw aria-hidden="true" /> {t("listeningPractice.reviewAgain")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={onBack}>
        <ArrowLeft aria-hidden="true" /> {t("practice.exit")}
      </DropdownMenuItem>
    </>
  );

  const topBar = (
    <StudyTopBar
      onBack={onBack}
      title={currentSet?.name || t("listeningPractice.title")}
      subtitle={t("listeningPractice.remaining", { count: queue.length })}
      progress={{
        value: progressPercentage / 100,
        label: `${knownCount} / ${originalLength}`,
        ariaLabel: t("listeningPractice.percentKnown", { percent: Math.round(progressPercentage) }),
      }}
      extra={
        <Button
          variant="ghost"
          size="icon"
          className="size-10 shrink-0 rounded-full"
          onClick={handleUndo}
          disabled={history.length === 0}
          aria-label={t("listeningPractice.undo")}
          title={t("listeningPractice.undo")}
        >
          <Undo2 className="size-5" aria-hidden="true" />
        </Button>
      }
      menu={menu}
    />
  );

  const bottomBar = queue.length > 0 ? (
    <StudyBottomBar>
      <Button
        variant="outline"
        onClick={() => handleGrade("learning")}
        className="h-14 min-w-0 flex-1 gap-1.5 rounded-2xl border-2 border-orange-300 px-2 text-sm font-bold sm:text-base text-orange-700 hover:bg-orange-50 dark:border-orange-500/50 dark:text-orange-300 dark:hover:bg-orange-500/10"
      >
        <RotateCcw className="size-5" aria-hidden="true" /> <span className="truncate">{t("listeningPractice.stillLearning")}</span>
      </Button>
      <Button
        variant="outline"
        size="icon"
        onClick={handleSkip}
        disabled={queue.length < 2}
        className="size-14 shrink-0 rounded-2xl"
        aria-label={t("listeningPractice.skip")}
        title={t("listeningPractice.skip")}
      >
        <SkipForward className="size-5" aria-hidden="true" />
      </Button>
      <Button
        onClick={() => handleGrade("know")}
        className="h-14 min-w-0 flex-1 gap-1.5 rounded-2xl bg-emerald-600 px-2 text-sm font-bold sm:text-base text-white hover:bg-emerald-700"
      >
        <Check className="size-5" aria-hidden="true" /> <span className="truncate">{t("listeningPractice.know")}</span>
      </Button>
    </StudyBottomBar>
  ) : undefined;

  return (
    <LazyMotion features={loadMotionFeatures} strict>
    <MotionConfig reducedMotion="user">
    <StudyScreen topBar={topBar}>
      <StudyBody wide bottomBar={bottomBar}>
        {/* Counters */}
        <div className="mb-4 flex items-center justify-between gap-3 text-sm font-semibold">
          <m.span key={`learning-${learningCount}`} initial={{ scale: 1.1 }} animate={{ scale: 1 }} className="flex items-center gap-2 text-orange-700 dark:text-orange-300">
            <span className="flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-orange-500 px-2 tabular-nums">{learningCount}</span>
            {t("listeningPractice.stillLearning")}
          </m.span>
          <m.span key={`known-${knownCount}`} initial={{ scale: 1.1 }} animate={{ scale: 1 }} className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            {t("listeningPractice.know")}
            <span className="flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-emerald-500 px-2 tabular-nums">{knownCount}</span>
          </m.span>
        </div>

        {/* 3D Flashcard Container */}
        <div className="perspective-1000 relative flex w-full flex-col items-center justify-center pb-5">
            {queue.length > 0 ? (
              <>
              {/* The next cards peek out under the top one (only these few are rendered). */}
              {queue.slice(1, 3).map((card, i) => (
                <div
                  key={`stack-${i}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 rounded-3xl border-2 bg-card shadow-sm"
                  style={{
                    bottom: "1.25rem",
                    transform: `translateY(${(i + 1) * 9}px) scale(${1 - (i + 1) * 0.05})`,
                    transformOrigin: "bottom center",
                    opacity: 1 - (i + 1) * 0.25,
                    zIndex: -1 - i,
                  }}
                />
              ))}
              <m.div
                key={cardKey}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={1}
                dragDirectionLock={true}
                dragSnapToOrigin={false}
                onDragEnd={handleDragEnd}
                animate={controls}
                whileTap={{ scale: 0.99 }}
                className={`group relative w-full cursor-grab touch-pan-y active:cursor-grabbing ${FACE_MIN_H}`}
                onClick={() => !isFlipped && setIsFlipped(true)}
                style={{ x, rotate, transformStyle: "preserve-3d" }}
              >
                {/* Flipping wrapper */}
                <m.div
                  className="relative w-full"
                  initial={false}
                  animate={{ rotateY: isFlipped ? 180 : 0 }}
                  transition={{ duration: 0.6, type: "spring", stiffness: 260, damping: 20 }}
                  style={{ transformStyle: "preserve-3d" }}
                >

                  {/* FRONT FACE */}
                  <m.div
                    className={`backface-hidden flex w-full flex-col rounded-3xl border-2 bg-card p-5 md:p-8 ${
                      !isFlipped ? `relative ${FACE_MIN_H}` : 'absolute inset-0 overflow-hidden'
                    }`}
                    style={{ backfaceVisibility: "hidden", borderColor, boxShadow }}
                  >
                    {dragOverlays}
                    <div className="mb-2 flex items-start justify-between">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => { e.stopPropagation(); setShowHint(!showHint); }}
                        aria-pressed={showHint}
                        className="rounded-full text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10"
                      >
                        <Lightbulb className="size-4" aria-hidden="true" />
                        {t("listeningPractice.hint")}
                      </Button>
                      <span className="pt-2 text-xs font-medium text-muted-foreground">{t("listeningPractice.tapToFlip")}</span>
                    </div>

                    <div className={`flex w-full flex-col items-center text-center ${currentCard?.imageUrl ? 'justify-start' : 'flex-1 justify-center'}`}>
                      <div className="flex w-full shrink-0 flex-col items-center py-2">
                        {currentCard?.imageUrl && imageBlock(currentCard.imageUrl, "max-h-[32vh] md:max-h-[40vh]")}
                        <h1 className="w-full shrink-0 text-center text-3xl font-bold break-words whitespace-pre-wrap text-foreground md:text-4xl">
                          <SafeHtml html={currentCard?.q || ""} />
                        </h1>

                        {showHint && (
                          <m.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="mx-auto mt-5 max-w-sm shrink-0 rounded-2xl bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-100"
                          >
                            {currentCard?.a ? t("listeningPractice.hintText", { text: currentCard.a.substring(0, Math.max(3, Math.floor(currentCard.a.length / 3))) }) : t("listeningPractice.hintFallback")}
                          </m.div>
                        )}
                      </div>
                    </div>

                    <div className="mt-auto flex items-center justify-center gap-4 pt-5">
                      <Button
                        onClick={handleManualSpeak}
                        size="lg"
                        aria-label={t("listeningPractice.playAudio")}
                        className="size-16 rounded-full bg-purple-600 text-white shadow-lg shadow-purple-600/25 hover:bg-purple-700"
                      >
                        <Volume2 className="size-8" aria-hidden="true" />
                      </Button>

                      {autoSpeak && (
                        <Button
                          onClick={togglePlayPause}
                          aria-label={isPlaying ? t("listeningPractice.pauseAuto") : t("listeningPractice.startAuto")}
                          className={`size-16 rounded-full text-white shadow-lg ${isPlaying ? "bg-red-500 hover:bg-red-600" : "bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600"}`}
                        >
                          {isPlaying ? <Pause className="size-8" aria-hidden="true" /> : <Play className="ml-1 size-8" aria-hidden="true" />}
                        </Button>
                      )}
                    </div>

                    {autoSpeak && isPlaying && (
                      <div className="mt-4 flex items-center justify-center gap-2 text-sm text-purple-700 motion-safe:animate-pulse dark:text-purple-300">
                        <RefreshCw className="size-4 motion-safe:animate-spin" aria-hidden="true" />
                        {t("listeningPractice.autoRepeating", { seconds: repeatDelay })}
                      </div>
                    )}

                  </m.div>

                  {/* BACK FACE */}
                  <m.div
                    className={`backface-hidden flex w-full flex-col rounded-3xl border-2 bg-card p-5 md:p-8 ${
                      isFlipped ? `relative ${FACE_MIN_H}` : 'absolute inset-0 overflow-hidden'
                    }`}
                    style={{
                      backfaceVisibility: "hidden",
                      transform: "rotateY(180deg)",
                      borderColor,
                      boxShadow
                    }}
                    onClick={() => setIsFlipped(false)}
                  >
                    {dragOverlays}
                    <div className="mb-2 shrink-0 text-center text-xs font-semibold text-muted-foreground">{t("listeningPractice.answer")}</div>
                    <div className={`flex w-full flex-1 flex-col items-center overflow-y-auto text-center ${currentCard?.imageUrl ? 'justify-start' : 'justify-center'}`}>
                      <div className="flex w-full shrink-0 flex-col items-center py-2">
                        {currentCard?.imageUrl && imageBlock(currentCard.imageUrl, "max-h-40 md:max-h-56")}
                        <div className={`w-full shrink-0 text-xl font-medium break-words whitespace-pre-wrap ${currentCard?.a && currentCard.a.length > 150 ? 'line-clamp-5' : ''} ${currentCard?.a ? "text-foreground" : "text-muted-foreground italic"}`}>
                          {currentCard?.a ? <SafeHtml html={currentCard.a} /> : t("listeningPractice.noAnswer")}
                        </div>
                        {currentCard?.a && currentCard.a.length > 150 && (
                          <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setExpandedText({ title: t("listeningPractice.answer"), content: currentCard.a ?? "" }); }} className="mt-2 shrink-0 text-primary">
                            <Maximize2 className="mr-1 size-3" aria-hidden="true" /> {t("listeningPractice.readMore")}
                          </Button>
                        )}
                        {hasStudyTips(currentCard) && (
                          <div className="mt-5 w-full rounded-2xl border bg-secondary/40 p-4 text-left text-sm">
                            <StudyTips easy={currentCard.easy} keywords={currentCard.keywords} memory={currentCard.memory} />
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="mt-auto flex flex-col items-center justify-center gap-2 pt-4 text-center text-xs font-medium text-muted-foreground sm:flex-row sm:gap-4">
                      <span className="flex items-center gap-1">{rich(t("listeningPractice.swipeLearning"), { arrow: <ArrowLeft className="size-3"/> })}</span>
                      <span className="flex items-center gap-1">{rich(t("listeningPractice.swipeKnow"), { arrow: <ArrowLeft className="size-3 rotate-180"/> })}</span>
                    </div>
                  </m.div>

                </m.div>
              </m.div>
              </>
            ) : (
              <m.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex w-full max-w-lg flex-col items-center rounded-3xl border bg-card p-6 text-center shadow-sm md:p-10"
              >
                <div className="study-pop mb-4 flex size-16 items-center justify-center rounded-full bg-emerald-500/15">
                  <Trophy className="size-8 text-emerald-600" aria-hidden="true" />
                </div>
                <h2 className="mb-1 text-2xl font-bold text-foreground">{t("listeningPractice.sessionComplete")}</h2>
                <p className="mb-5 text-sm text-muted-foreground">{t("listeningPractice.sessionCompleteBody")}</p>
                <div className="mb-6 grid w-full grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-emerald-500/10 p-3">
                    <p className="text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-300">{gotItCount}</p>
                    <p className="text-xs font-medium text-emerald-800 dark:text-emerald-200">{t("listeningPractice.know")}</p>
                  </div>
                  <div className="rounded-2xl bg-orange-500/10 p-3">
                    <p className="text-2xl font-bold text-orange-700 tabular-nums dark:text-orange-300">{missedCards.length}</p>
                    <p className="text-xs font-medium text-orange-800 dark:text-orange-200">{t("listeningPractice.stillLearning")}</p>
                  </div>
                </div>
                <div className="grid w-full gap-2">
                  {missedCards.length > 0 && (
                    <Button onClick={practiseMissed} className="h-12 w-full rounded-xl bg-orange-600 text-base text-white hover:bg-orange-700">
                      <RotateCcw className="size-4" aria-hidden="true" /> {t("listeningPractice.practiseMissed", { count: missedCards.length })}
                    </Button>
                  )}
                  <Button onClick={restartDeck} variant={missedCards.length > 0 ? "outline" : "default"} className="h-12 w-full rounded-xl text-base">
                    {t("listeningPractice.restart")}
                  </Button>
                </div>
              </m.div>
            )}
        </div>

        <p className="mt-3 hidden items-center justify-center gap-2 text-xs text-muted-foreground md:flex">
          <Keyboard className="size-4" aria-hidden="true" /> {t("listeningPractice.keysHintFull")}
        </p>
      </StudyBody>

      {/* Audio settings */}
      <Drawer open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto w-full max-w-md">
            <DrawerHeader className="text-left">
              <DrawerTitle>{t("listeningPractice.settings")}</DrawerTitle>
              <DrawerDescription>{t("listeningPractice.settingsHint")}</DrawerDescription>
            </DrawerHeader>
            <div className="space-y-5 px-4 pb-6">
              <div>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <label htmlFor="listening-speed" className="font-semibold">{t("listeningPractice.speed")}</label>
                  <span className="font-medium tabular-nums">{playbackSpeed.toFixed(1)}x</span>
                </div>
                <input
                  id="listening-speed"
                  type="range"
                  min="0.5"
                  max="2"
                  step="0.1"
                  value={playbackSpeed}
                  onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-purple-600"
                />
              </div>
              <div className="flex min-h-11 items-center justify-between gap-3">
                <label htmlFor="listening-auto" className="text-sm font-semibold">{t("listeningPractice.autoSpeak")}</label>
                <Switch id="listening-auto" checked={autoSpeak} onCheckedChange={setAutoSpeak} />
              </div>
              {autoSpeak && (
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold">{t("listeningPractice.delay")}</span>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="icon" className="size-11 rounded-xl" onClick={() => setRepeatDelay(Math.max(1, repeatDelay - 1))} aria-label={t("listeningPractice.delayLess")}>
                      <Minus className="size-4" aria-hidden="true" />
                    </Button>
                    <span className="w-6 text-center font-bold tabular-nums">{repeatDelay}</span>
                    <Button variant="outline" size="icon" className="size-11 rounded-xl" onClick={() => setRepeatDelay(Math.min(20, repeatDelay + 1))} aria-label={t("listeningPractice.delayMore")}>
                      <Plus className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
              <div className="flex min-h-11 items-center justify-between gap-3">
                <label htmlFor="track-progress" className="text-sm font-semibold">{t("listeningPractice.trackProgress")}</label>
                <Switch id="track-progress" checked={isTrackProgress} onCheckedChange={setIsTrackProgress} />
              </div>
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Expansion Dialog */}
      <Dialog open={!!expandedText} onOpenChange={(open) => !open && setExpandedText(null)}>
        <DialogContent className="flex max-h-[80vh] max-w-2xl flex-col overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-center text-sm font-semibold opacity-70">
              {expandedText?.title}
            </DialogTitle>
          </DialogHeader>
          <div className="mt-2 pb-4 text-left font-serif text-lg leading-relaxed whitespace-pre-wrap">
            <SafeHtml as="div" html={expandedText?.content || ""} />
            {hasStudyTips(currentCard) && (
              <div className="mt-6 w-full rounded-2xl border bg-secondary/40 p-4 font-sans text-sm">
                <StudyTips easy={currentCard.easy} keywords={currentCard.keywords} memory={currentCard.memory} />
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Fullscreen Image Dialog */}
      <Dialog open={!!fullscreenImageSrc} onOpenChange={(open) => !open && setFullscreenImageSrc(null)}>
        <DialogContent className="h-[98vh] max-h-[98vh] w-[98vw] max-w-[98vw] border-none bg-transparent p-0 shadow-none [&>button]:hidden" showCloseButton={false}>
          <DialogTitle className="sr-only">{t("listeningPractice.fullscreenImageAlt")}</DialogTitle>
          <div className="flex h-full w-full items-center justify-center p-4" onClick={() => setFullscreenImageSrc(null)}>
            {fullscreenImageSrc && (
              <img
                src={fullscreenImageSrc}
                className="max-h-[95vh] max-w-full rounded-xl object-contain shadow-2xl"
                alt={t("listeningPractice.fullscreenImageAlt")}
                onClick={(e) => e.stopPropagation()}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </StudyScreen>
    </MotionConfig>
    </LazyMotion>
  );
}
