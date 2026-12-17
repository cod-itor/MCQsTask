"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useAttemptSaver } from "@/lib/progress/use-attempt-saver";
import { useSubjects } from "@/lib/subject-context";
import { SafeHtml } from "@/components/safe-html";
import { htmlToPlainText } from "@/lib/safe-html";
import type { ListeningQuestion } from "@/lib/types";
import { shuffleArray } from "@/lib/shuffle";
import { Button } from "@/components/ui/button";
import { Pause, Play, RefreshCw, Volume2, ArrowLeft, Check, XCircle, RotateCcw, Settings, Shuffle, Lightbulb, Maximize2, X, Keyboard } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/lib/i18n/client";
import { resultsWithUniqueIds } from "@/lib/question-keys";
import { rich } from "@/lib/i18n/rich";
import { m, AnimatePresence, LazyMotion, MotionConfig, useAnimation, PanInfo, useMotionValue, useTransform } from "framer-motion";

// Animation features (including drag) load after the page is interactive.
const loadMotionFeatures = () => import("./flashcard-motion-features").then((mod) => mod.default);
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Stable empty list: a new [] on every render would re-run the queue effect forever.
const EMPTY_QUESTIONS: ListeningQuestion[] = [];

interface ListeningPracticeProps {
  onBack: () => void;
  darkMode: boolean;
  onOpenMobileSidebar?: () => void;
}

export default function ListeningPractice({
  onBack,
  darkMode,
  onOpenMobileSidebar,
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
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenImageSrc, setFullscreenImageSrc] = useState<string | null>(null);
  const [isTrackProgress, setIsTrackProgress] = useState(true);
  const [history, setHistory] = useState<{ card: any, action: "know" | "learning" }[]>([]);
  
  // Old Audio Settings State
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isShuffled, setIsShuffled] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [repeatDelay, setRepeatDelay] = useState(3);
  const [expandedText, setExpandedText] = useState<{title: string, content: string} | null>(null);

  const controls = useAnimation();
  const containerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const x = useMotionValue(0);
  
  const knowOpacity = useTransform(x, [20, 100], [0, 1]);
  const learningOpacity = useTransform(x, [-20, -100], [0, 1]);
  
  const borderColor = useTransform(
    x,
    [-100, 0, 100],
    [
      "rgba(249, 115, 22, 1)", // Orange
      darkMode ? "rgba(51, 65, 85, 1)" : "rgba(243, 232, 255, 1)", // Normal
      "rgba(34, 197, 94, 1)" // Green
    ]
  );
  
  const boxShadow = useTransform(
    x,
    [-100, 0, 100],
    [
      "0 0 40px rgba(249, 115, 22, 0.4)",
      darkMode ? "0 25px 50px -12px rgba(15, 23, 42, 0.5)" : "0 25px 50px -12px rgba(126, 34, 206, 0.05)",
      "0 0 40px rgba(34, 197, 94, 0.4)"
    ]
  );

  const currentCard = queue[0];

  // Progress: one attempt per run through the deck (first answer per card counts).
  const saveAttempt = useAttemptSaver();
  const sessionStartRef = useRef(0);
  const attemptSavedRef = useRef(false);
  useEffect(() => {
    if (queue.length > 0 || history.length === 0 || attemptSavedRef.current || !currentSet) return;
    attemptSavedRef.current = true;
    // First answer per card, keyed by the card itself: older decks can have
    // missing or repeated ids.
    const firstAnswer = new Map<object, { questionId: unknown; correct: boolean }>();
    for (const entry of history) {
      const card = entry.card;
      if (card && !firstAnswer.has(card)) firstAnswer.set(card, { questionId: card.id, correct: entry.action === "know" });
    }
    const all = [...firstAnswer.values()];
    saveAttempt({
      practiceSetId: currentSet.id,
      mode: "listening",
      score: all.filter((r) => r.correct).length,
      total: all.length,
      durationMs: Math.max(0, Date.now() - sessionStartRef.current),
      // Per-question results only where the id names exactly one card.
      results: resultsWithUniqueIds(all, questions),
    });
  }, [queue.length, history, currentSet, saveAttempt]);

  // Shuffle effect
  useEffect(() => {
    sessionStartRef.current = Date.now();
    attemptSavedRef.current = false;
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
    
    const hasKorean = /[\u3131-\uD79D]/ugi.test(text);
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

  const handleGrade = async (action: "know" | "learning") => {
    if (!currentCard || queue.length === 0) return;
    
    // Stop playing when moving to next
    window.speechSynthesis.cancel();

    // Animate out
    await controls.start({
      x: action === "know" ? 500 : -500,
      opacity: 0,
      rotate: action === "know" ? 20 : -20,
      transition: { duration: 0.3 }
    });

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
    controls.set({ x: 0, opacity: 1, rotate: 0 });
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    
    window.speechSynthesis.cancel();
    const lastAction = history[history.length - 1];
    setHistory(prev => prev.slice(0, -1));
    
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

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(err => {
        console.error(`Error attempting to enable full-screen mode: ${err.message} (${err.name})`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (queue.length === 0) return;
      
      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped(prev => !prev);
      } else if (e.code === "ArrowLeft") {
        handleGrade("learning");
      } else if (e.code === "ArrowRight") {
        handleGrade("know");
      } else if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        handleUndo();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [queue, isFlipped, isTrackProgress, history]);

  const handleDragEnd = (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const threshold = 100;
    if (info.offset.x > threshold) {
      handleGrade("know");
    } else if (info.offset.x < -threshold) {
      handleGrade("learning");
    } else {
      controls.start({ x: 0, opacity: 1, rotate: 0, transition: { type: "spring", stiffness: 300, damping: 20 } });
    }
  };

  if (!questions || questions.length === 0) {
    // Don't flash "no data" while the saved selection is still being restored.
    if (!isSelectionReady) return null;
    return (
      <div className={`min-h-screen pt-20 transition-colors duration-300 ${"bg-background text-foreground"}`}>
        <div className="container mx-auto px-4 max-w-4xl py-8">
          <Button onClick={onBack} variant="ghost" className="mb-6">
            <ArrowLeft className="w-4 h-4 mr-2" /> {t("common.back")}
          </Button>
          <div className="text-center py-12">
            <h2 className="text-2xl font-bold mb-4">{t("listeningPractice.emptyTitle")}</h2>
            <p className="text-gray-500 mb-6">{t("listeningPractice.emptyBody")}</p>
            <Button onClick={onBack}>{t("listeningPractice.returnToDashboard")}</Button>
          </div>
        </div>
      </div>
    );
  }

  // Progress logic
  const originalLength = questions.length;
  // Progress is based on known cards. Wait, if we shuffle or reset, we should track how many are known vs total.
  // We can just calculate percentage based on (knownCount + (originalLength - queue.length - knownCount))
  // A simpler way is: (total answered) / total * 100
  const answeredCount = originalLength - queue.length;
  // Wait, if learningCount increases, queue length doesn't change! 
  // Let's use (knownCount + learningCount) as the total actions, but it could exceed originalLength.
  // Actually, standard progress is `(originalLength - queue.length + knownCount) / (originalLength) `? No.
  // Let's just say progress = knownCount / originalLength * 100
  const progressPercentage = (knownCount / originalLength) * 100;

  return (
    <LazyMotion features={loadMotionFeatures} strict>
    <MotionConfig reducedMotion="user">
    <div 
      ref={containerRef}
      className={`fixed inset-0 z-[100] flex flex-col transition-colors duration-300 overflow-y-auto ${"bg-gray-50 dark:bg-slate-900"} ${isFullscreen ? "p-0" : "pt-4 md:pt-8"}`}
    >


      {/* Main Content Area */}
      <div className="flex-1 shrink-0 container mx-auto px-4 max-w-5xl py-6 flex flex-col relative min-h-full">
        
        {/* Settings Bar & Back Button */}
        <div className="flex items-center justify-between mb-6">
          {!isFullscreen ? (
            <Button onClick={onBack} variant="ghost" className={"text-gray-600 hover:text-gray-900 hover:bg-gray-200 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800"}>
              <ArrowLeft className="w-4 h-4 mr-2" /> {t("common.back")}
            </Button>
          ) : <div />}
          
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsShuffled(!isShuffled)}
              className={isShuffled ? "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800" : ("dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300")}
            >
              <Shuffle className="w-4 h-4 mr-2" />
              {isShuffled ? t("practice.shuffled") : t("listeningPractice.shuffle")}
            </Button>
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className={"dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"}>
                  <Settings className="w-4 h-4 mr-2" />
                  {t("listeningPractice.settings")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className={`w-56 p-2 z-[110] ${"dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200"}`}>
                <div className="mb-2 px-2 pb-2 border-b border-gray-200 dark:border-slate-700">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold">{t("listeningPractice.speed")}</span>
                    <span className="text-sm font-medium">{playbackSpeed.toFixed(1)}x</span>
                  </div>
                  <div className="px-1 py-2">
                    <input
                      type="range"
                      min="0.5"
                      max="2"
                      step="0.1"
                      value={playbackSpeed}
                      onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                      className="w-full accent-purple-600 cursor-pointer h-2 bg-gray-200 rounded-lg appearance-none dark:bg-slate-700"
                    />
                  </div>
                </div>
                
                <div className="mb-2 px-2 py-2 border-b border-gray-200 dark:border-slate-700">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold">{t("listeningPractice.autoSpeak")}</span>
                    <Switch checked={autoSpeak} onCheckedChange={setAutoSpeak} />
                  </div>
                  {autoSpeak && (
                    <div className="flex items-center justify-between text-sm">
                      <span>{t("listeningPractice.delay")}</span>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="icon" className="h-6 w-6" onClick={() => setRepeatDelay(Math.max(1, repeatDelay - 1))}>-</Button>
                        <span className="w-4 text-center">{repeatDelay}</span>
                        <Button variant="outline" size="icon" className="h-6 w-6" onClick={() => setRepeatDelay(Math.min(20, repeatDelay + 1))}>+</Button>
                      </div>
                    </div>
                  )}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mb-6">
          <div className="flex justify-between text-sm mb-2 font-medium">
            <span className={"text-muted-foreground"}>
              {t("listeningPractice.remaining", { count: queue.length })}
            </span>
            <span className={"text-blue-600 dark:text-blue-400"}>{t("listeningPractice.percentKnown", { percent: Math.round(progressPercentage) })}</span>
          </div>
          <div className={`h-2 rounded-full overflow-hidden ${"bg-gray-200 dark:bg-slate-800"}`}>
            <div 
              className="h-full bg-purple-600 transition-all duration-300 ease-out"
              style={{ width: `${progressPercentage}%` }}
            ></div>
          </div>
        </div>

        {/* Top Controls */}
        <div className="flex justify-end items-center gap-2 w-full max-w-3xl mx-auto mb-2">
          <Button variant="ghost" size="icon" onClick={handleUndo} disabled={history.length === 0} title={t("listeningPractice.undo")} className={"text-gray-500 hover:text-gray-900 dark:text-slate-400 dark:hover:text-white"}>
            <RotateCcw className="w-5 h-5" />
          </Button>
        </div>

        {/* Score Counters (Quizlet style) */}
        <div className="flex justify-between items-center w-full max-w-3xl mx-auto mb-4 px-2">
          {/* Still learning (Left) */}
          <m.div 
            key={`learning-${learningCount}`}
            initial={{ scale: 1.1 }}
            animate={{ scale: 1 }}
            className="flex items-center gap-3 font-bold text-lg"
          >
            <div className={`flex items-center justify-center min-w-[2.5rem] h-10 px-3 rounded-full border-2 ${"border-orange-500 text-orange-600 dark:border-orange-500 dark:text-orange-400"}`}>
              {learningCount}
            </div>
            <span className={"text-orange-600 dark:text-orange-400"}>{t("listeningPractice.stillLearning")}</span>
          </m.div>

          {/* Known (Right) */}
          <m.div 
            key={`known-${knownCount}`}
            initial={{ scale: 1.1 }}
            animate={{ scale: 1 }}
            className="flex items-center gap-3 font-bold text-lg"
          >
            <span className={"text-emerald-600 dark:text-emerald-400"}>{t("listeningPractice.know")}</span>
            <div className={`flex items-center justify-center min-w-[2.5rem] h-10 px-3 rounded-full border-2 ${"border-emerald-500 text-emerald-600 dark:border-emerald-500 dark:text-emerald-400"}`}>
              {knownCount}
            </div>
          </m.div>
        </div>

        {/* 3D Flashcard Container */}
        <div className="shrink-0 flex flex-col items-center justify-center relative perspective-1000 mb-8 w-full min-h-[400px]">
          <AnimatePresence mode="wait">
            {queue.length > 0 ? (
              <m.div
                key={currentCard?.q || "empty"}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={1}
                dragDirectionLock={true}
                onDragEnd={handleDragEnd}
                animate={controls}
                className={`w-full max-w-3xl relative cursor-pointer group min-h-[400px] sm:min-h-[450px] md:min-h-[500px]`}
                onClick={() => !isFlipped && setIsFlipped(true)}
                style={{ x, transformStyle: "preserve-3d" }}
              >
                {/* Flipping wrapper */}
                <m.div
                  className={`w-full relative`}
                  initial={false}
                  animate={{ rotateY: isFlipped ? 180 : 0 }}
                  transition={{ duration: 0.6, type: "spring", stiffness: 260, damping: 20 }}
                  style={{ transformStyle: "preserve-3d" }}
                >
                  
                  {/* FRONT FACE (Merged UI) */}
                  <m.div 
                    className={`w-full backface-hidden rounded-3xl p-6 md:p-10 flex flex-col border-2 ${
                      !isFlipped ? 'relative min-h-[400px] sm:min-h-[450px] md:min-h-[500px]' : 'absolute inset-0 overflow-hidden'
                    } ${
                      "bg-card"
                    }`}
                    style={{ backfaceVisibility: "hidden", borderColor, boxShadow }}
                  >
                    {/* Drag Overlays */}
                    <m.div 
                      className={`absolute inset-0 z-50 flex items-center justify-center rounded-3xl pointer-events-none ${"bg-card"}`}
                      style={{ opacity: knowOpacity }}
                    >
                      <span className="text-6xl md:text-8xl font-black text-emerald-500 drop-shadow-md tracking-tighter">{t("listeningPractice.know")}</span>
                    </m.div>
                    <m.div 
                      className={`absolute inset-0 z-50 flex items-center justify-center rounded-3xl pointer-events-none ${"bg-card"}`}
                      style={{ opacity: learningOpacity }}
                    >
                      <span className="text-5xl md:text-7xl font-black text-orange-500 drop-shadow-md tracking-tighter text-center leading-tight">{rich(t("listeningPractice.stillLearningOverlay"), { br: <br /> })}</span>
                    </m.div>
                    <div className="flex justify-between items-start mb-4">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => { e.stopPropagation(); setShowHint(!showHint); }}
                        className={"text-yellow-600 hover:bg-yellow-50 dark:text-yellow-500 dark:hover:bg-yellow-500/10"}
                      >
                        <Lightbulb className="w-4 h-4 mr-2" />
                        {t("listeningPractice.hint")}
                      </Button>
                    </div>

                    <div className={`flex flex-col items-center text-center px-2 w-full mb-6 ${currentCard?.imageUrl ? 'justify-start' : 'flex-1 justify-center'}`}>
                      <div className="w-full py-4 flex flex-col items-center shrink-0">
                        {currentCard?.imageUrl && (
                          <div className="mb-4 w-full flex justify-center relative group/image shrink-0">
                            <img draggable={false} src={currentCard.imageUrl} alt={t("listeningPractice.imageAlt")} className="max-w-full rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 select-none" style={{ maxHeight: '60vh' }} />
                            <Button 
                              variant="secondary" 
                              size="icon" 
                              className="absolute top-2 right-2 md:opacity-0 md:group-hover/image:opacity-100 transition-opacity rounded-full bg-black/50 hover:bg-black/70 text-white border-0"
                              onClick={(e) => { e.stopPropagation(); setFullscreenImageSrc(currentCard.imageUrl!); }}
                            >
                              <Maximize2 className="w-4 h-4" />
                            </Button>
                          </div>
                        )}
                        <h1 className={`font-bold break-words w-full text-center whitespace-pre-wrap text-2xl sm:text-3xl md:text-4xl ${"text-foreground"} shrink-0`}>
                          <SafeHtml html={currentCard?.q || ""} />
                        </h1>
                        
                        {showHint && (
                          <m.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={`mt-6 mx-auto p-4 rounded-xl text-sm max-w-sm shrink-0 ${"bg-gray-100 text-gray-600 dark:bg-slate-700 dark:text-slate-300"}`}
                          >
                            {currentCard?.a ? t("listeningPractice.hintText", { text: currentCard.a.substring(0, Math.max(3, Math.floor(currentCard.a.length / 3))) }) : t("listeningPractice.hintFallback")}
                          </m.div>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-center gap-6 mt-auto">
                      <Button 
                        onClick={handleManualSpeak}
                        variant="outline"
                        size="lg"
                        className={`rounded-full w-16 h-16 ${"border-purple-200 text-purple-600 hover:bg-purple-50 dark:border-purple-500/30 dark:text-purple-400 dark:hover:bg-purple-500/20"}`}
                      >
                        <Volume2 className="w-8 h-8" />
                      </Button>
                      
                      {autoSpeak && (
                        <Button
                          onClick={togglePlayPause}
                          className={`rounded-full w-20 h-20 shadow-lg ${isPlaying ? "bg-red-500 hover:bg-red-600" : "bg-purple-600 hover:bg-purple-700"} text-white`}
                        >
                          {isPlaying ? <Pause className="w-10 h-10" /> : <Play className="w-10 h-10 ml-1" />}
                        </Button>
                      )}
                    </div>

                    {autoSpeak && isPlaying && (
                      <div className={`mt-6 text-sm flex items-center justify-center gap-2 ${"text-purple-600 dark:text-purple-400"} animate-pulse`}>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        {t("listeningPractice.autoRepeating", { seconds: repeatDelay })}
                      </div>
                    )}
                    
                  </m.div>

                  {/* BACK FACE */}
                  <m.div 
                    className={`w-full backface-hidden rounded-3xl p-8 flex flex-col border-2 ${
                      isFlipped ? 'relative min-h-[400px] sm:min-h-[450px] md:min-h-[500px]' : 'absolute inset-0 overflow-hidden'
                    } ${
                      "bg-card"
                    }`}
                    style={{ 
                      backfaceVisibility: "hidden", 
                      transform: "rotateY(180deg)",
                      borderColor, 
                      boxShadow 
                    }}
                    onClick={() => setIsFlipped(false)}
                  >
                    {/* Drag Overlays */}
                    <m.div 
                      className={`absolute inset-0 z-50 flex items-center justify-center rounded-3xl pointer-events-none ${"bg-card"}`}
                      style={{ opacity: knowOpacity }}
                    >
                      <span className="text-6xl md:text-8xl font-black text-emerald-500 drop-shadow-md tracking-tighter">{t("listeningPractice.know")}</span>
                    </m.div>
                    <m.div 
                      className={`absolute inset-0 z-50 flex items-center justify-center rounded-3xl pointer-events-none ${"bg-card"}`}
                      style={{ opacity: learningOpacity }}
                    >
                      <span className="text-5xl md:text-7xl font-black text-orange-500 drop-shadow-md tracking-tighter text-center leading-tight">{rich(t("listeningPractice.stillLearningOverlay"), { br: <br /> })}</span>
                    </m.div>
                    <div className="text-center opacity-50 text-sm mb-4 shrink-0">{t("listeningPractice.answer")}</div>
                    <div className={`flex-1 flex flex-col items-center text-center overflow-y-auto w-full ${currentCard?.imageUrl ? 'justify-start' : 'justify-center'}`}>
                      <div className="w-full py-4 flex flex-col items-center shrink-0">
                        {currentCard?.imageUrl && (
                          <div className="mb-4 w-full flex justify-center max-h-48 md:max-h-56 relative group/image shrink-0">
                            <img draggable={false} src={currentCard.imageUrl} alt={t("listeningPractice.imageAlt")} className="max-w-full max-h-full object-contain rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 select-none" />
                            <Button 
                              variant="secondary" 
                              size="icon" 
                              className="absolute top-2 right-2 md:group-hover/image:opacity-100 md:opacity-0 transition-opacity rounded-full bg-black/50 hover:bg-black/70 text-white border-0"
                              onClick={(e) => { e.stopPropagation(); setFullscreenImageSrc(currentCard.imageUrl!); }}
                            >
                              <Maximize2 className="w-4 h-4" />
                            </Button>
                          </div>
                        )}
                        <div className={`text-xl font-medium break-words w-full whitespace-pre-wrap ${currentCard?.a && currentCard.a.length > 150 ? 'line-clamp-5' : ''} ${currentCard?.a ? ("text-foreground") : `italic ${"text-muted-foreground"}`} shrink-0`}>
                          {currentCard?.a ? <SafeHtml html={currentCard.a} /> : t("listeningPractice.noAnswer")}
                        </div>
                        {currentCard?.a && currentCard.a.length > 150 && (
                          <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setExpandedText({ title: t("listeningPractice.answer"), content: currentCard.a ?? "" }); }} className={`mt-2 ${"text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"} shrink-0`}>
                            <Maximize2 className="w-3 h-3 mr-1" /> {t("listeningPractice.readMore")}
                          </Button>
                        )}
                        {(currentCard?.easy || currentCard?.keywords || currentCard?.memory) && (
                          <div className={`w-full text-left space-y-3 mt-6 p-4 rounded-xl border ${"bg-slate-50 border-slate-200 dark:bg-slate-900/50 dark:border-slate-700/50"}`}>
                            {currentCard?.easy && (
                              <div className="space-y-1">
                                <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-emerald-600 dark:text-emerald-400"}`}>
                                  <span>🟢</span> {t("practice.tipEasy")}
                                </div>
                                <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={currentCard.easy} />
                              </div>
                            )}
                            {currentCard?.keywords && (
                              <div className="space-y-1">
                                <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-amber-600 dark:text-amber-400"}`}>
                                  <span>🔑</span> {t("practice.tipKeywords")}
                                </div>
                                <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={currentCard.keywords} />
                              </div>
                            )}
                            {currentCard?.memory && (
                              <div className="space-y-1">
                                <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-blue-600 dark:text-blue-400"}`}>
                                  <span>🧠</span> {t("practice.tipMemory")}
                                </div>
                                <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={currentCard.memory} />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="mt-auto text-center text-sm font-medium opacity-50 flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
                      <span className="flex items-center gap-1">{rich(t("listeningPractice.swipeLearning"), { arrow: <ArrowLeft className="w-3 h-3"/> })}</span>
                      <span className="flex items-center gap-1">{rich(t("listeningPractice.swipeKnow"), { arrow: <ArrowLeft className="w-3 h-3 rotate-180"/> })}</span>
                    </div>
                  </m.div>

                </m.div>
              </m.div>
            ) : (
              <m.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`w-full max-w-lg p-12 rounded-3xl text-center shadow-2xl border flex flex-col items-center ${
                  "bg-white border-gray-200 dark:bg-slate-800 dark:border-slate-700"
                }`}
              >
                <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mb-6">
                  <Check className="w-10 h-10 text-green-500" />
                </div>
                <h2 className={`text-3xl font-bold mb-4 ${"text-foreground"}`}>{t("listeningPractice.sessionComplete")}</h2>
                <p className={`mb-8 ${"text-muted-foreground"}`}>{t("listeningPractice.sessionCompleteBody")}</p>
                <Button 
                  onClick={() => {
                    sessionStartRef.current = Date.now();
                    attemptSavedRef.current = false;
                    setQueue([...questions]);
                    setKnownCount(0);
                    setLearningCount(0);
                    setHistory([]);
                  }} 
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white py-6 text-lg rounded-xl"
                >
                  {t("listeningPractice.reviewAgain")}
                </Button>
              </m.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Actions */}
        <div className="mt-auto pb-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6 max-w-2xl mx-auto w-full">
            <div className="flex items-center gap-3 w-full justify-center">
              <Button
                variant="outline"
                size="lg"
                disabled={queue.length === 0}
                onClick={() => handleGrade("learning")}
                className={`flex-1 max-w-[200px] h-16 rounded-2xl text-lg font-bold border-2 transition-all ${
                  "border-orange-200 text-orange-600 hover:bg-orange-50 dark:border-orange-500/50 dark:text-orange-400 dark:hover:bg-orange-500/10 dark:hover:border-orange-500"
                }`}
              >
                <X className="w-6 h-6 mr-2" /> {t("listeningPractice.stillLearning")}
              </Button>
              
              <Button
                size="lg"
                disabled={queue.length === 0}
                onClick={() => handleGrade("know")}
                className={`flex-1 max-w-[200px] h-16 rounded-2xl text-lg font-bold transition-all bg-green-500 hover:bg-green-600 text-white shadow-lg shadow-green-500/20`}
              >
                <Check className="w-6 h-6 mr-2" /> {t("listeningPractice.know")}
              </Button>
            </div>
          </div>
          
          <div className="flex justify-center items-center gap-6 mt-8">
             <div className="flex items-center gap-2">
                <Switch 
                  id="track-progress" 
                  checked={isTrackProgress}
                  onCheckedChange={setIsTrackProgress}
                />
                <label htmlFor="track-progress" className={`text-sm ${"text-muted-foreground"}`}>
                  {t("listeningPractice.trackProgress")}
                </label>
             </div>
             <div className={`text-xs flex items-center gap-2 opacity-50 ${"text-muted-foreground"}`}>
               <Keyboard className="w-4 h-4" /> {t("listeningPractice.keysHint")}
             </div>
          </div>
        </div>

      </div>
      {/* Expansion Dialog */}
      <Dialog open={!!expandedText} onOpenChange={(open) => !open && setExpandedText(null)}>
        <DialogContent className={`max-w-2xl max-h-[80vh] overflow-y-auto flex flex-col ${"bg-white text-gray-900 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"}`}>
          <DialogHeader>
            <DialogTitle className="text-center opacity-70 text-sm uppercase tracking-wider font-semibold">
              {expandedText?.title}
            </DialogTitle>
          </DialogHeader>
                    <div className="mt-4 text-left font-serif leading-relaxed text-lg whitespace-pre-wrap pb-6">
            <SafeHtml as="div" html={expandedText?.content || ""} />
            
            {(currentCard?.easy || currentCard?.keywords || currentCard?.memory) && (
              <div className={`w-full text-left space-y-3 mt-6 p-4 rounded-xl border ${"bg-slate-50 border-slate-200 dark:bg-slate-800/50 dark:border-slate-700/50"}`}>
                {currentCard?.easy && (
                  <div className="space-y-1">
                    <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-emerald-600 dark:text-emerald-400"}`}>
                      <span>🟢</span> {t("practice.tipEasy")}
                    </div>
                    <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={currentCard.easy} />
                  </div>
                )}
                {currentCard?.keywords && (
                  <div className="space-y-1">
                    <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-amber-600 dark:text-amber-400"}`}>
                      <span>🔑</span> {t("practice.tipKeywords")}
                    </div>
                    <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={currentCard.keywords} />
                  </div>
                )}
                {currentCard?.memory && (
                  <div className="space-y-1">
                    <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-blue-600 dark:text-blue-400"}`}>
                      <span>🧠</span> {t("practice.tipMemory")}
                    </div>
                    <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={currentCard.memory} />
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      
      {/* Fullscreen Image Dialog */}
      <Dialog open={!!fullscreenImageSrc} onOpenChange={(open) => !open && setFullscreenImageSrc(null)}>
        <DialogContent className="max-w-[98vw] max-h-[98vh] w-[98vw] h-[98vh] p-0 bg-transparent border-none shadow-none [&>button]:hidden" showCloseButton={false}>
          <div className="w-full h-full flex items-center justify-center p-4" onClick={() => setFullscreenImageSrc(null)}>
            {fullscreenImageSrc && (
              <img 
                src={fullscreenImageSrc} 
                className="max-w-full max-h-[95vh] object-contain rounded-xl shadow-2xl" 
                alt={t("listeningPractice.fullscreenImageAlt")}
                onClick={(e) => e.stopPropagation()}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
    </MotionConfig>
    </LazyMotion>
  );
}
