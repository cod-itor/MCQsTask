"use client";

import { useState } from "react";
import { BookOpen, Check, ChevronDown, Download, Home, Lightbulb, Minus, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ExamState, MCQ } from "@/lib/types";
import { SafeHtml } from "@/components/safe-html";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import {
  OptionCard,
  QuestionText,
  ResultBanner,
  Segmented,
  StudyBody,
  StudyBottomBar,
  StudyScreen,
  StudyTips,
  StudyTopBar,
  hasStudyTips,
  type OptionState,
} from "@/components/study/study-ui";

interface ResultsProps {
  state: ExamState;
  onRestart: () => void;
  darkMode: boolean;
}

type Filter = "all" | "correct" | "incorrect";

/** Review items rendered per step (sets can have hundreds of questions). */
const PAGE_SIZE = 30;

export default function Results({ state, onRestart }: ResultsProps) {
  const t = useT();
  const correct = state.questions.filter(
    (q, i) => state.answers[i] === q.answer
  ).length;
  const incorrect = state.questions.length - correct;
  // After an exam, the mistakes are what matter most: show them first.
  const [filter, setFilterState] = useState<Filter>(() => (incorrect > 0 ? "incorrect" : "all"));
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [retrying, setRetrying] = useState(false);
  const setFilter = (next: Filter) => {
    setFilterState(next);
    setVisibleCount(PAGE_SIZE);
  };
  const percentage =
    state.questions.length > 0 ? Math.round((correct / state.questions.length) * 100) : 0;

  const filteredQuestions = state.questions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q, idx }) => {
      if (filter === "all") return true;
      if (filter === "correct") return state.answers[idx] === q.answer;
      if (filter === "incorrect") return state.answers[idx] !== q.answer;
      return true;
    });

  const incorrectQuestions = state.questions.filter((q, i) => state.answers[i] !== q.answer);

  const handleExport = () => {
    const exportData = {
      score: correct,
      total: state.questions.length,
      percentage: percentage,
      date: new Date().toLocaleString(),
      answers: state.questions.map((q, idx) => ({
        question: q.q,
        // Each question's own answer (null when it wasn't answered).
        yourAnswer: state.answers[idx] !== undefined ? q.opts[state.answers[idx]] : null,
        correctAnswer: q.opts[q.answer],
        correct: state.answers[idx] === q.answer,
      })),
    };
    const json = JSON.stringify(exportData, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `exam-results-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (retrying) {
    return <RetryIncorrect questions={incorrectQuestions} onDone={() => setRetrying(false)} />;
  }

  const tone = percentage >= 70 ? "good" : percentage >= 50 ? "mid" : "low";

  return (
    <div className="min-h-screen bg-background pt-24 md:pt-28">
      <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 pb-12 sm:px-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
        {/* Score summary */}
        <section className="relative overflow-hidden rounded-3xl border bg-card p-5 lg:sticky lg:top-28">
          {percentage >= 90 && <Confetti />}
          <h1 className="text-center text-lg font-semibold">{t("results.title")}</h1>
          <ScoreRing percent={percentage} tone={tone} label={t("results.score")} />
          <p className="text-center font-semibold">
            {t(percentage >= 90 ? "results.cheerGreat" : percentage >= 70 ? "results.cheerGood" : "results.cheerKeepGoing")}
          </p>
          <p className="text-center text-sm text-muted-foreground">
            {t("results.summary", { correct, total: state.questions.length })}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-emerald-500/10 p-3 text-center">
              <p className="text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-300">{correct}</p>
              <p className="text-xs font-medium text-emerald-800 dark:text-emerald-200">{t("results.correct")}</p>
            </div>
            <div className="rounded-2xl bg-red-500/10 p-3 text-center">
              <p className="text-2xl font-bold text-red-700 tabular-nums dark:text-red-300">{incorrect}</p>
              <p className="text-xs font-medium text-red-800 dark:text-red-200">{t("results.incorrect")}</p>
            </div>
          </div>
          <div className="mt-5 grid gap-2">
            {incorrect > 0 && (
              <Button className="h-12 rounded-xl bg-orange-600 text-base font-semibold text-white hover:bg-orange-700" onClick={() => setRetrying(true)}>
                <RotateCcw className="size-4" aria-hidden="true" /> {t("results.retryIncorrect", { count: incorrect })}
              </Button>
            )}
            <Button className="h-12 rounded-xl text-base font-semibold" onClick={onRestart}>
              <Home className="size-4" aria-hidden="true" /> {t("results.backToDashboard")}
            </Button>
            <Button variant="ghost" className="h-11 rounded-xl text-muted-foreground" onClick={handleExport}>
              <Download className="size-4" aria-hidden="true" /> {t("results.export")}
            </Button>
          </div>
        </section>

        {/* Question review */}
        <section className="min-w-0">
          <h2 className="mb-3 text-lg font-semibold">{t("results.reviewAnswers")}</h2>
          <Segmented
            value={filter}
            onChange={setFilter}
            label={t("results.filterLabel")}
            options={[
              { value: "all", label: t("results.filterAll", { count: state.questions.length }) },
              { value: "correct", label: t("results.filterCorrect", { count: correct }) },
              { value: "incorrect", label: t("results.filterIncorrect", { count: incorrect }) },
            ]}
          />
          {filteredQuestions.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {t("results.noMatch")}
            </p>
          ) : (
            <>
              <ul className="mt-4 space-y-2">
                {filteredQuestions.slice(0, visibleCount).map(({ q, idx }) => (
                  <ReviewItem key={idx} number={idx + 1} question={q} userAnswer={state.answers[idx]} />
                ))}
              </ul>
              {filteredQuestions.length > visibleCount && (
                <div className="mt-4 text-center">
                  <p className="mb-2 text-xs text-muted-foreground">
                    {t("results.showing", { shown: visibleCount, total: filteredQuestions.length })}
                  </p>
                  <Button variant="outline" className="h-11 rounded-full px-6" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>
                    {t("results.showMore")}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

const CONFETTI_COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#db2777", "#7c3aed", "#0ea5e9"];

/** A short, light burst for great scores (CSS only; hidden with reduced motion). */
function Confetti() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-72" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => {
        const left = (i * 37) % 100;
        const style = {
          left: `${left}%`,
          background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          "--dx": `${((i * 53) % 80) - 40}px`,
          "--rot": `${(i % 2 ? 1 : -1) * (180 + ((i * 47) % 360))}deg`,
          "--delay": `${(i % 7) * 0.06}s`,
          "--dur": `${1.4 + (i % 5) * 0.15}s`,
        } as React.CSSProperties;
        return (
          <span
            key={i}
            className={cn("study-confetti-piece absolute top-0 block opacity-0", i % 3 ? "h-2.5 w-1.5 rounded-sm" : "size-2 rounded-full")}
            style={style}
          />
        );
      })}
    </div>
  );
}

function ScoreRing({ percent, tone, label }: { percent: number; tone: "good" | "mid" | "low"; label: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto my-4 size-40">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-secondary" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - percent / 100)}
          className={cn(
            "transition-[stroke-dashoffset] duration-700 ease-out",
            tone === "good" ? "stroke-emerald-500" : tone === "mid" ? "stroke-amber-500" : "stroke-red-500"
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-bold tabular-nums">{percent}%</span>
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}

function ReviewItem({ number, question, userAnswer }: { number: number; question: MCQ; userAnswer: number | undefined }) {
  const t = useT();
  const isCorrect = userAnswer === question.answer;
  const unanswered = userAnswer === undefined;
  const StatusIcon = isCorrect ? Check : unanswered ? Minus : X;
  return (
    <li>
      <details className="group/item rounded-2xl border bg-card">
        <summary className="flex min-h-14 cursor-pointer list-none items-start gap-3 rounded-2xl p-3 hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          <span
            className={cn(
              "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-white",
              isCorrect ? "bg-emerald-600" : unanswered ? "bg-slate-400 dark:bg-slate-600" : "bg-red-600"
            )}
          >
            <StatusIcon className="size-4" aria-hidden="true" />
            <span className="sr-only">
              {isCorrect ? t("results.correct") : unanswered ? t("results.notAnswered") : t("results.incorrect")}
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="text-xs font-semibold text-muted-foreground">{t("results.questionNumber", { number })}</span>
            <SafeHtml as="span" html={question.q} className="line-clamp-2 block text-sm font-medium break-words group-open/item:line-clamp-none" />
          </span>
          <ChevronDown className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-open/item:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-2 border-t p-3">
          {question.opts.map((option, index) => {
            const isAnswer = index === question.answer;
            const isUser = index === userAnswer;
            return (
              <div
                key={index}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border px-3 py-2 text-sm",
                  isAnswer && "border-emerald-500 bg-emerald-500/10",
                  isUser && !isAnswer && "border-red-500 bg-red-500/10",
                  !isAnswer && !isUser && "opacity-70"
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold",
                    isAnswer ? "bg-emerald-600 text-white" : isUser ? "bg-red-600 text-white" : "bg-secondary"
                  )}
                  aria-hidden="true"
                >
                  {isAnswer ? <Check className="size-3.5" /> : isUser ? <X className="size-3.5" /> : String.fromCharCode(65 + index)}
                </span>
                <SafeHtml html={option} className="min-w-0 flex-1 break-words" />
                {isAnswer && <span className="shrink-0 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{t("results.correct")}</span>}
                {isUser && !isAnswer && <span className="shrink-0 text-xs font-semibold text-red-700 dark:text-red-300">{t("results.yourAnswerTag")}</span>}
              </div>
            );
          })}
          {unanswered && <p className="text-xs font-medium text-muted-foreground">{t("results.notAnswered")}</p>}
          {question.explanation && (
            <div className="rounded-xl bg-secondary/60 p-3 text-sm">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-bold text-primary">
                <BookOpen className="size-3.5" aria-hidden="true" /> {t("practice.explanationTitle")}
              </p>
              <SafeHtml as="div" html={question.explanation} className="break-words whitespace-pre-wrap" />
            </div>
          )}
          {hasStudyTips(question) && (
            <div className="rounded-xl bg-secondary/60 p-3 text-sm">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                <Lightbulb className="size-3.5" aria-hidden="true" /> {t("practice.tipsTitle")}
              </p>
              <StudyTips easy={question.easy} keywords={question.keywords} memory={question.memory} />
            </div>
          )}
        </div>
      </details>
    </li>
  );
}

/** Quick second try at the questions answered wrong (or skipped). Not saved anywhere. */
function RetryIncorrect({ questions, onDone }: { questions: MCQ[]; onDone: () => void }) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [finished, setFinished] = useState(false);
  const q = questions[index];
  const choice = picked[index];
  const answered = choice !== undefined;
  const correctCount = questions.filter((qq, i) => picked[i] === qq.answer).length;
  const isLast = index === questions.length - 1;

  const stateOf = (i: number): OptionState => {
    if (!answered) return "idle";
    if (i === q.answer) return choice === i ? "correct" : "missed";
    if (i === choice) return "wrong";
    return "dim";
  };

  const topBar = (
    <StudyTopBar
      onBack={onDone}
      backIcon="close"
      backLabel={t("results.backToResults")}
      title={t("results.retryTitle")}
      progress={{
        value: questions.length ? Object.keys(picked).length / questions.length : 0,
        label: `${Math.min(index + 1, questions.length)} / ${questions.length}`,
      }}
    />
  );

  if (finished || !q) {
    return (
      <StudyScreen topBar={topBar}>
        <StudyBody>
          <div className="mx-auto max-w-sm py-10 text-center">
            <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <RotateCcw className="size-7" aria-hidden="true" />
            </span>
            <p className="text-xl font-semibold">{t("results.retryDoneTitle")}</p>
            <p className="mt-2 mb-6 text-muted-foreground">
              {t("practice.sessionDoneBody", { correct: correctCount, total: questions.length })}
            </p>
            <Button className="h-12 w-full rounded-xl" onClick={onDone}>
              {t("results.backToResults")}
            </Button>
          </div>
        </StudyBody>
      </StudyScreen>
    );
  }

  return (
    <StudyScreen topBar={topBar}>
      <StudyBody
        bottomBar={
          <StudyBottomBar>
            <Button
              className="h-12 flex-1 rounded-xl text-base font-semibold"
              disabled={!answered}
              onClick={() => (isLast ? setFinished(true) : setIndex(index + 1))}
            >
              {isLast ? t("common.done") : t("common.next")}
            </Button>
          </StudyBottomBar>
        }
      >
        <div key={index} className="space-y-5 motion-safe:animate-in motion-safe:fade-in-0">
          <QuestionText html={q.q} />
          <div className="grid gap-2.5" role="group" aria-label={t("practice.optionsAria")}>
            {q.opts.map((opt, i) => (
              <OptionCard
                key={i}
                letter={String.fromCharCode(65 + i)}
                html={opt}
                state={stateOf(i)}
                disabled={answered}
                onClick={() => setPicked((p) => (p[index] === undefined ? { ...p, [index]: i } : p))}
              />
            ))}
          </div>
          {answered && (
            <ResultBanner correct={choice === q.answer} title={choice === q.answer ? t("practice.correct") : t("practice.incorrect")}>
              {q.explanation && <SafeHtml as="div" html={q.explanation} className="whitespace-pre-wrap" />}
            </ResultBanner>
          )}
        </div>
      </StudyBody>
    </StudyScreen>
  );
}
