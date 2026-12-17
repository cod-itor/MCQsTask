"use client"

import { useState, useEffect, useRef, useSyncExternalStore } from "react"
import { useSubjects } from "@/lib/subject-context"
import { SafeHtml } from "@/components/safe-html"
import { Button } from "@/components/ui/button"
import { ArrowLeft, BookOpen, ChevronDown, ChevronLeft, ChevronRight, Check, CheckCircle2, Lightbulb, ListChecks, RotateCcw, XCircle } from "lucide-react"
import type { ReadingPassage, ReadingQuestion } from "@/lib/types"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { useT } from "@/lib/i18n/client"
import { cn } from "@/lib/utils"
import {
  ExpandCard,
  OptionCard,
  ResultBanner,
  StudyBottomBar,
  StudyScreen,
  StudyTips,
  StudyTopBar,
  hasStudyTips,
  type OptionState,
} from "@/components/study/study-ui"

interface ReadingPracticeProps {
  onBack: () => void
  darkMode: boolean
  onOpenMobileSidebar?: () => void
}

/** Key for a question's answer within the current passage. */
const answerKey = (questionIndex: number) => String(questionIndex)

const EMPTY_PASSAGES: ReadingPassage[] = [];

const WIDE_QUERY = "(min-width: 1024px)"
const subscribeWide = (cb: () => void) => {
  const mql = window.matchMedia(WIDE_QUERY)
  mql.addEventListener("change", cb)
  return () => mql.removeEventListener("change", cb)
}
/** Large screens show the passage and the questions side by side. */
const useIsWide = () =>
  useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => false)

const normalize = (s: string | undefined) => (s || "").trim().toLowerCase()

export default function ReadingPractice({ onBack }: ReadingPracticeProps) {
  const t = useT()
  const { activeSubjectId, activeReadingSetId, getReadingSet, isSelectionReady } = useSubjects()
  const currentSet = getReadingSet(activeSubjectId, activeReadingSetId)
  const passages = currentSet ? currentSet.passages : EMPTY_PASSAGES
  const isWide = useIsWide()

  const [currentPassageIndex, setCurrentPassageIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null)
  // Number of unanswered questions when Submit was pressed too early (null = no error).
  const [submitError, setSubmitError] = useState<number | null>(null)
  // Phones: which pane is showing.
  const [tab, setTab] = useState<"passage" | "questions">("passage")
  const questionsRef = useRef<HTMLDivElement>(null)

  const currentPassage = passages[currentPassageIndex]

  // Reset state when changing passages
  useEffect(() => {
    setAnswers({})
    setIsSubmitted(false)
    setOpenPopoverId(null)
    setSubmitError(null)
    setTab("passage")
  }, [currentPassageIndex])

  if (!currentPassage) {
    // Don't flash "no passages" while the saved selection is still being restored.
    if (!isSelectionReady) return null
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="text-center">
          <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <BookOpen className="size-7" aria-hidden="true" />
          </span>
          <p className="mb-6 text-xl font-semibold">{t("readingPractice.noPassages")}</p>
          <Button onClick={onBack} className="h-11 rounded-full px-6">
            {t("readingPractice.goBack")}
          </Button>
        </div>
      </div>
    )
  }

  const handleAnswerChange = (questionId: string, value: string) => {
    if (isSubmitted) return
    setAnswers((prev) => ({
      ...prev,
      [questionId]: value,
    }))
  }

  const handleSubmit = () => {
    const unansweredCount = currentPassage.questions.filter((q, i) => {
      const ans = answers[answerKey(i)];
      return !ans || ans.trim() === "";
    }).length;

    setTab("questions")
    questionsRef.current?.scrollTo({ top: 0, behavior: "smooth" })

    if (unansweredCount > 0) {
      setSubmitError(unansweredCount);
      return;
    }

    setSubmitError(null);
    setIsSubmitted(true);
  }

  const handleTryAgain = () => {
    setAnswers({})
    setIsSubmitted(false)
    setSubmitError(null)
  }

  const handleNext = () => {
    if (currentPassageIndex < passages.length - 1) {
      setCurrentPassageIndex((prev) => prev + 1)
    }
  }

  const handlePrev = () => {
    if (currentPassageIndex > 0) {
      setCurrentPassageIndex((prev) => prev - 1)
    }
  }

  // Filter out used options for the top sticky box
  const unusedGlobalOptions = (currentPassage.globalOptions || []).filter(
    (opt) => !Object.values(answers).includes(opt)
  )

  const calculateScore = () => {
    if (!currentPassage) return 0
    let correct = 0
    currentPassage.questions.forEach((q, i) => {
      const userAnswer = answers[answerKey(i)]?.trim().toLowerCase() || ""
      const correctAnswer = q.answer.trim().toLowerCase()
      if (userAnswer === correctAnswer) {
        correct++
      }
    })
    return correct
  }

  const totalQuestions = currentPassage.questions.length
  const answeredCount = currentPassage.questions.filter((_, i) => (answers[answerKey(i)] || "").trim() !== "").length

  const feedbackFor = (q: ReadingQuestion, isCorrect: boolean, showCorrect: boolean) => (
    <div className="mt-3 space-y-2">
      {isCorrect ? (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" /> {t("practice.correct")}
        </p>
      ) : (
        showCorrect && (
          <p className="flex items-start gap-1.5 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-800 dark:text-red-200">
            <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              {t("readingPractice.correctAnswerIs")} <span className="font-semibold"><SafeHtml html={q.answer} /></span>
            </span>
          </p>
        )
      )}
      {hasStudyTips(q) && (
        <ExpandCard title={t("practice.tipsTitle")} icon={<Lightbulb className="size-4 text-amber-500" aria-hidden="true" />}>
          <StudyTips easy={q.easy} keywords={q.keywords} memory={q.memory} />
        </ExpandCard>
      )}
    </div>
  )

  const renderQuestion = (q: ReadingQuestion, index: number) => {
    // Answers are keyed by position: older passages can have missing or repeated ids.
    const qKey = answerKey(index)
    const parts = q.text.split("[blank]")
    const userAnswer = answers[qKey] || ""
    const isCorrect = isSubmitted && normalize(userAnswer) === normalize(q.answer)
    const isIncorrect = isSubmitted && !isCorrect
    const hasBlank = q.text.includes("[blank]")

    // Determine which options to use for this question (local or global)
    // We filter out options that have been used by OTHER questions
    const usedByOthers = Object.entries(answers)
      .filter(([id]) => id !== qKey)
      .map(([, val]) => val)

    const optionsToUse = (q.options && q.options.length > 0
      ? q.options
      : (currentPassage.globalOptions || []))
      .filter(opt => !usedByOthers.includes(opt))

    const number = (
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs font-bold text-secondary-foreground">
        {index + 1}
      </span>
    )

    if (!hasBlank) {
      const stateOf = (opt: string): OptionState => {
        const selected = userAnswer === opt
        if (!isSubmitted) return selected ? "selected" : "idle"
        if (selected) return isCorrect ? "correct" : "wrong"
        if (isIncorrect && normalize(opt) === normalize(q.answer)) return "missed"
        return "dim"
      }
      return (
        <li key={qKey} className="rounded-2xl border bg-card p-4">
          <div className="mb-3 flex items-start gap-3">
            {number}
            <SafeHtml as="div" html={q.text} className="min-w-0 flex-1 pt-0.5 font-semibold break-words whitespace-pre-wrap" />
          </div>
          <div className="grid gap-2">
            {optionsToUse.map((opt, optIndex) => (
              <OptionCard
                key={optIndex}
                letter={String.fromCharCode(65 + optIndex)}
                html={opt}
                state={stateOf(opt)}
                disabled={isSubmitted}
                onClick={() => !isSubmitted && handleAnswerChange(qKey, opt)}
              />
            ))}
          </div>
          {isSubmitted && feedbackFor(q, isCorrect, true)}
        </li>
      )
    }

    const blankTone = isSubmitted
      ? isCorrect
        ? "border-emerald-500 bg-emerald-500/10"
        : "border-red-500 bg-red-500/10"
      : userAnswer
        ? "border-primary bg-primary/5"
        : "border-dashed border-input bg-background hover:border-primary/60"

    const dropHandlers = {
      onDragOver: (e: React.DragEvent) => {
        if (!isSubmitted) e.preventDefault()
      },
      onDrop: (e: React.DragEvent) => {
        if (isSubmitted) return
        e.preventDefault()
        const droppedData = e.dataTransfer.getData("text/plain")
        if (droppedData) {
          handleAnswerChange(qKey, droppedData)
        }
      },
    }

    return (
      <li key={qKey} className="rounded-2xl border bg-card p-4">
        <div className="flex items-start gap-3">
          {number}
          <div className="min-w-0 flex-1 leading-[2.6rem] break-words whitespace-pre-wrap">
            {parts.map((part, i) => (
              <span key={i}>
                {part}
                {i < parts.length - 1 && (
                  <span className="mx-1 inline-flex max-w-full items-center gap-1 align-middle leading-normal">
                    {optionsToUse.length > 0 ? (
                      <Popover
                        open={openPopoverId === qKey}
                        onOpenChange={(open) => {
                          if (!isSubmitted) setOpenPopoverId(open ? qKey : null)
                        }}
                      >
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className={cn(
                              "inline-flex min-h-11 max-w-[16rem] min-w-[8.5rem] items-center justify-between gap-2 rounded-xl border-2 px-3 py-1.5 text-left text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-default",
                              blankTone
                            )}
                            disabled={isSubmitted}
                            {...dropHandlers}
                          >
                            <span className={cn("truncate", !userAnswer && "text-muted-foreground")}>
                              {userAnswer || t("readingPractice.selectPlaceholder")}
                            </span>
                            {!isSubmitted && <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden="true" />}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[min(18rem,calc(100vw-2rem))] p-0" align="start">
                          <Command filter={(value, search) => {
                            if (value.toLowerCase().includes(search.toLowerCase())) return 1
                            return 0
                          }}>
                            <CommandInput placeholder={t("readingPractice.searchOptions")} />
                            <CommandList className="max-h-[40vh] md:max-h-[300px]">
                              <CommandEmpty>{t("readingPractice.noOption")}</CommandEmpty>
                              <CommandGroup>
                                {optionsToUse.map((opt) => (
                                  <CommandItem
                                    key={opt}
                                    value={opt}
                                    className="min-h-11"
                                    onSelect={() => {
                                      handleAnswerChange(qKey, opt)
                                      setOpenPopoverId(null)
                                    }}
                                  >
                                    <Check
                                      className={`mr-2 h-4 w-4 ${userAnswer === opt ? "opacity-100" : "opacity-0"
                                        }`}
                                    />
                                    {opt}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    ) : (
                      <input
                        type="text"
                        className={cn(
                          "min-h-11 w-40 max-w-full rounded-xl border-2 px-3 py-1.5 text-base focus:ring-[3px] focus:ring-ring/50 focus:outline-none",
                          blankTone
                        )}
                        value={userAnswer}
                        onChange={(e) => handleAnswerChange(qKey, e.target.value)}
                        disabled={isSubmitted}
                        placeholder="..."
                        {...dropHandlers}
                      />
                    )}

                    {isSubmitted && isCorrect && <CheckCircle2 className="size-5 shrink-0 text-emerald-600" aria-label={t("practice.correct")} />}
                    {isSubmitted && isIncorrect && <XCircle className="size-5 shrink-0 text-red-600" aria-label={t("practice.incorrect")} />}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
        {isSubmitted && feedbackFor(q, isCorrect, true)}
      </li>
    )
  }

  const globalOptionsPanel = unusedGlobalOptions.length > 0 && !isSubmitted ? (
    <div className="rounded-2xl border border-emerald-600/25 bg-emerald-500/5 p-3">
      <p className="mb-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
        {t("readingPractice.availableOptions")}
        <span className="ml-2 hidden font-normal opacity-70 lg:inline">{t("readingPractice.dragHint")}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {unusedGlobalOptions.map((opt, i) => (
          <span
            key={i}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("text/plain", opt)
              e.dataTransfer.effectAllowed = "copy"
            }}
            className="cursor-grab rounded-lg border border-emerald-600/25 bg-background px-2.5 py-1.5 text-sm font-medium active:cursor-grabbing"
          >
            {opt}
          </span>
        ))}
      </div>
    </div>
  ) : null;

  const passageContent = (
    <article className="mx-auto w-full max-w-prose px-4 py-5 sm:px-6 md:py-8">
      <h2 className="mb-4 font-serif text-2xl font-bold md:text-3xl">{currentPassage.header}</h2>
      <div className="font-serif text-[17px] leading-loose break-words whitespace-pre-wrap text-foreground/90 md:text-lg">
        {currentPassage.content.split('[blank]').map((part, i, arr) => (
          <span key={i}>
            {part}
            {i < arr.length - 1 && <span className="mx-0.5 inline-block min-w-12 border-b-2 border-primary/60 align-baseline" aria-label={t("readingPractice.blankAria")}>&nbsp;</span>}
          </span>
        ))}
      </div>
    </article>
  )

  const score = calculateScore()
  const questionsContent = (
    <div className="space-y-4 py-5 md:py-8">
      {isSubmitted && (
        <ResultBanner
          correct={score === totalQuestions}
          title={t("readingPractice.score", { score, total: totalQuestions })}
        />
      )}
      {submitError !== null && (
        <p role="alert" className="flex items-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-sm font-semibold text-red-800 dark:text-red-200">
          <XCircle className="size-5 shrink-0" aria-hidden="true" />
          {t("readingPractice.unanswered", { count: submitError })}
        </p>
      )}
      {globalOptionsPanel}
      <ol className="space-y-3">{currentPassage.questions.map((q, idx) => renderQuestion(q, idx))}</ol>
    </div>
  )

  const isFirst = currentPassageIndex === 0
  const isLastPassage = currentPassageIndex === passages.length - 1

  const bottomBar = (
    <StudyBottomBar>
      <Button
        variant="outline"
        size="icon"
        className="size-12 shrink-0 rounded-xl"
        onClick={handlePrev}
        disabled={isFirst}
        aria-label={t("readingPractice.previousPassage")}
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </Button>
      {!isSubmitted ? (
        <Button className="h-12 min-w-0 flex-1 rounded-xl bg-emerald-600 text-base font-semibold text-white hover:bg-emerald-700" onClick={handleSubmit}>
          <span className="truncate">{t("readingPractice.submit")}</span>
        </Button>
      ) : !isLastPassage ? (
        <Button className="h-12 min-w-0 flex-1 rounded-xl text-base font-semibold" onClick={handleNext}>
          <span className="truncate">{t("readingPractice.nextPassage")}</span>
        </Button>
      ) : (
        <Button variant="outline" className="h-12 min-w-0 flex-1 rounded-xl text-base font-semibold" onClick={handleTryAgain}>
          <RotateCcw className="size-4" aria-hidden="true" /> <span className="truncate">{t("readingPractice.tryAgain")}</span>
        </Button>
      )}
      {isSubmitted && !isLastPassage ? (
        <Button
          variant="outline"
          size="icon"
          className="size-12 shrink-0 rounded-xl"
          onClick={handleTryAgain}
          aria-label={t("readingPractice.tryAgain")}
        >
          <RotateCcw className="size-5" aria-hidden="true" />
        </Button>
      ) : (
        <Button
          variant="outline"
          size="icon"
          className="size-12 shrink-0 rounded-xl"
          onClick={handleNext}
          disabled={isLastPassage}
          aria-label={t("readingPractice.nextPassage")}
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </Button>
      )}
    </StudyBottomBar>
  )

  const menu = (
    <>
      <DropdownMenuItem onSelect={handlePrev} disabled={isFirst}>
        <ChevronLeft aria-hidden="true" /> {t("readingPractice.previousPassage")}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={handleNext} disabled={isLastPassage}>
        <ChevronRight aria-hidden="true" /> {t("readingPractice.nextPassage")}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={handleTryAgain} disabled={!isSubmitted && answeredCount === 0}>
        <RotateCcw aria-hidden="true" /> {t("readingPractice.tryAgain")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={onBack}>
        <ArrowLeft aria-hidden="true" /> {t("practice.exit")}
      </DropdownMenuItem>
    </>
  )

  const topBar = (
    <StudyTopBar
      onBack={onBack}
      title={currentSet?.name || t("readingPractice.title")}
      subtitle={t("readingPractice.passageOf", { current: currentPassageIndex + 1, total: passages.length })}
      progress={{
        value: totalQuestions ? answeredCount / totalQuestions : 0,
        label: `${answeredCount} / ${totalQuestions}`,
        ariaLabel: t("practice.progressAria", { answered: answeredCount, total: totalQuestions }),
      }}
      menu={menu}
    />
  )

  if (isWide) {
    return (
      <StudyScreen topBar={topBar}>
        <div className="grid h-full grid-cols-2">
          <div className="h-full overflow-y-auto border-r bg-card/40">{passageContent}</div>
          <div ref={questionsRef} className="h-full overflow-y-auto">
            <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col px-6">
              <div className="flex-1">{questionsContent}</div>
              {bottomBar}
            </div>
          </div>
        </div>
      </StudyScreen>
    )
  }

  return (
    <StudyScreen topBar={topBar} bodyRef={questionsRef}>
      <div className="flex min-h-full flex-col">
        <div className="sticky top-0 z-10 border-b bg-background/95 px-4 py-2 backdrop-blur" role="tablist" aria-label={t("readingPractice.title")}>
          <div className="mx-auto flex max-w-2xl rounded-xl bg-secondary p-1">
            {(["passage", "questions"] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => {
                  setTab(key)
                  questionsRef.current?.scrollTo({ top: 0 })
                }}
                className={cn(
                  "flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  tab === key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                )}
              >
                {key === "passage" ? (
                  <>
                    <BookOpen className="size-4" aria-hidden="true" /> {t("readingPractice.tabPassage")}
                  </>
                ) : (
                  <>
                    <ListChecks className="size-4" aria-hidden="true" /> {t("readingPractice.tabQuestions")}
                    <span className="rounded-full bg-primary/10 px-1.5 text-xs text-primary tabular-nums">
                      {answeredCount}/{totalQuestions}
                    </span>
                  </>
                )}
              </button>
            ))}
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 sm:px-6">
          <div className="flex-1" role="tabpanel">
            {tab === "passage" ? (
              <div className="-mx-4 sm:-mx-6">
                {passageContent}
                <div className="px-4 pb-6 sm:px-6">
                  <Button variant="secondary" className="h-12 w-full rounded-xl" onClick={() => { setTab("questions"); questionsRef.current?.scrollTo({ top: 0 }) }}>
                    <ListChecks className="size-4" aria-hidden="true" /> {t("readingPractice.goToQuestions")}
                  </Button>
                </div>
              </div>
            ) : (
              questionsContent
            )}
          </div>
          {bottomBar}
        </div>
      </div>
    </StudyScreen>
  )
}
