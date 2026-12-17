"use client"

import { useState, useEffect, useRef } from "react"
import { useAttemptSaver } from "@/lib/progress/use-attempt-saver"
import { useSubjects } from "@/lib/subject-context"
import { SafeHtml } from "@/components/safe-html"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Menu, ArrowLeft, CheckCircle2, XCircle, ChevronDown, Check } from "lucide-react"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsMobile } from "@/components/ui/use-mobile"
import { useT } from "@/lib/i18n/client"
import { resultsWithUniqueIds } from "@/lib/question-keys"

interface ReadingPracticeProps {
  onBack: () => void
  darkMode: boolean
  onOpenMobileSidebar?: () => void
}

/** Key for a question's answer within the current passage. */
const answerKey = (questionIndex: number) => String(questionIndex)

const EMPTY_PASSAGES: ReadingPassage[] = [];

export default function ReadingPractice({ onBack, darkMode, onOpenMobileSidebar }: ReadingPracticeProps) {
  const t = useT()
  const { activeSubjectId, activeReadingSetId, getReadingSet, isSelectionReady } = useSubjects()
  const currentSet = getReadingSet(activeSubjectId, activeReadingSetId)
  const passages = currentSet ? currentSet.passages : EMPTY_PASSAGES
  const isMobile = useIsMobile()

  const [currentPassageIndex, setCurrentPassageIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null)
  // Number of unanswered questions when Submit was pressed too early (null = no error).
  const [submitError, setSubmitError] = useState<number | null>(null)

  const currentPassage = passages[currentPassageIndex]
  const saveAttempt = useAttemptSaver()
  // When the current passage was opened (for the attempt's duration).
  const passageStartRef = useRef(0)

  // Reset state when changing passages
  useEffect(() => {
    passageStartRef.current = Date.now()
    setAnswers({})
    setIsSubmitted(false)
    setOpenPopoverId(null)
    setSubmitError(null)
  }, [currentPassageIndex])

  if (!currentPassage) {
    // Don't flash "no passages" while the saved selection is still being restored.
    if (!isSelectionReady) return null
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 ${"bg-background"}`}>
        <div className="text-center">
          <p className={`text-xl mb-4 ${"text-gray-600 dark:text-slate-300"}`}>{t("readingPractice.noPassages")}</p>
          <Button onClick={onBack} variant="outline" className={"dark:bg-slate-800 dark:text-white"}>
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

    if (unansweredCount > 0) {
      setSubmitError(unansweredCount);
      return;
    }

    setSubmitError(null);
    setIsSubmitted(true);

    // Save the passage's result to Progress in the background.
    if (currentSet) {
      const results = currentPassage.questions.map((q, i) => ({
        questionId: q.id,
        correct: (answers[answerKey(i)]?.trim().toLowerCase() || "") === q.answer.trim().toLowerCase(),
      }))
      saveAttempt({
        practiceSetId: currentSet.id,
        mode: "reading",
        score: results.filter((r) => r.correct).length,
        total: results.length,
        durationMs: Math.max(0, Date.now() - passageStartRef.current),
        // Per-question results only where the id names exactly one question.
        results: resultsWithUniqueIds(results, currentPassage.questions),
      })
    }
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

  const renderQuestion = (q: ReadingQuestion, index: number) => {
    // Answers are keyed by position: older passages can have missing or repeated ids.
    const qKey = answerKey(index)
    const parts = q.text.split("[blank]")
    const userAnswer = answers[qKey] || ""
    const isCorrect = isSubmitted && userAnswer.trim().toLowerCase() === q.answer.trim().toLowerCase()
    const isIncorrect = isSubmitted && userAnswer.trim().toLowerCase() !== q.answer.trim().toLowerCase()
    const hasBlank = q.text.includes("[blank]")

    // Determine which options to use for this question (local or global)
    // We filter out options that have been used by OTHER questions
    const usedByOthers = Object.entries(answers)
      .filter(([id, _]) => id !== qKey)
      .map(([_, val]) => val)

    const optionsToUse = (q.options && q.options.length > 0
      ? q.options
      : (currentPassage.globalOptions || []))
      .filter(opt => !usedByOthers.includes(opt))

    let inputClass = `mx-1 md:mx-2 px-2 md:px-3 py-1.5 border rounded-md inline-flex items-center justify-between text-sm min-w-[120px] md:min-w-[140px] focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors ${"bg-white border-gray-300 hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-600 dark:text-white"
      }`

    let textInputClass = `mx-1 md:mx-2 px-2 md:px-3 py-1.5 border rounded-md inline-block text-sm min-w-[120px] md:min-w-[140px] focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors ${"bg-white border-gray-300 dark:bg-slate-800 dark:border-slate-600 dark:text-white"
      }`

    if (isSubmitted) {
      if (isCorrect) {
        inputClass += "border-green-500 bg-green-50 dark:border-green-500 dark:bg-green-900/30"
        textInputClass += "border-green-500 bg-green-50 dark:border-green-500 dark:bg-green-900/30"
      } else {
        inputClass += "border-red-500 bg-red-50 dark:border-red-500 dark:bg-red-900/30"
        textInputClass += "border-red-500 bg-red-50 dark:border-red-500 dark:bg-red-900/30"
      }
    }

    if (!hasBlank) {
      return (
        <div key={qKey} className="mb-8">
          <div className="flex items-start mb-4">
            <span className={`font-bold mr-3 mt-1 ${"text-muted-foreground"}`}>
              {index + 1}.
            </span>
            <div className={`p-4 rounded-lg flex-1 border ${"bg-blue-50 border-blue-200 dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100"}`}>
              <h3 className={`text-base font-semibold break-words w-full whitespace-pre-wrap ${"text-foreground"}`}>
                <SafeHtml html={q.text} />
              </h3>
            </div>
          </div>
          
          <div className="space-y-3 pl-8">
            {optionsToUse.map((opt, optIndex) => {
              const selected = userAnswer === opt;
              const label = String.fromCharCode(65 + optIndex); // A, B, C, D
              
              let btnClass = `w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all text-left ${
                "bg-card border-border hover:bg-accent"
              } ${selected ? "ring-2 ring-blue-500" : ""}`

              if (isSubmitted && selected && isCorrect) {
                btnClass = `w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all text-left ${
                  "bg-green-50 border-green-400 dark:bg-green-900/40 dark:border-green-700"
                } ring-2 ring-green-500`
              } else if (isSubmitted && selected && isIncorrect) {
                btnClass = `w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all text-left ${
                  "bg-red-50 border-red-400 dark:bg-red-900/40 dark:border-red-700"
                } ring-2 ring-red-500`
              } else if (isSubmitted && isIncorrect && opt.trim().toLowerCase() === q.answer.trim().toLowerCase()) {
                btnClass = `w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all text-left ${
                  "bg-green-50 border-green-300 dark:bg-green-900/20 dark:border-green-700"
                }`
              }

              return (
                <button
                  key={optIndex}
                  disabled={isSubmitted}
                  onClick={() => !isSubmitted && handleAnswerChange(qKey, opt)}
                  className={btnClass}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 flex items-center justify-center rounded-md font-semibold text-sm flex-shrink-0 ${
                      "bg-secondary text-secondary-foreground"
                    }`}>
                      {label}
                    </div>
                    <span className={`break-words w-full whitespace-pre-wrap ${"text-foreground"}`}>
                      <SafeHtml html={opt} />
                    </span>
                  </div>
                  
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                    selected ? (isSubmitted && isIncorrect ? "border-red-500" : "border-blue-500") : ("border-gray-400 dark:border-slate-400")
                  }`}>
                    {selected && (
                      <div className={`w-2.5 h-2.5 rounded-full ${isSubmitted && isIncorrect ? "bg-red-500" : "bg-blue-500"}`} />
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {isSubmitted && isIncorrect && (
            <div className={`mt-4 ml-8 text-sm px-4 py-3 rounded-lg flex items-start gap-2 ${"bg-red-50 text-red-700 border border-red-100 dark:bg-red-900/20 dark:text-red-300 dark:border dark:border-red-900/50"}`}>
              <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold mb-1">{t("practice.incorrect")}</p>
                <p>{t("readingPractice.correctAnswerIs")} <span className="font-bold"><SafeHtml html={q.answer} /></span></p>
              </div>
            </div>
          )}
          {isSubmitted && isCorrect && (
            <div className={`mt-4 ml-8 text-sm px-4 py-3 rounded-lg flex items-start gap-2 ${"bg-green-50 text-green-700 border border-green-100 dark:bg-green-900/20 dark:text-green-300 dark:border dark:border-green-900/50"}`}>
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="font-semibold mt-0.5">{t("practice.correct")}</p>
            </div>
          )}
            {isSubmitted && (q.easy || q.keywords || q.memory) && (
              <div className={`mt-4 ${parts.length > 1 ? "" : "ml-8"} text-left space-y-3 p-4 rounded-xl border ${"bg-slate-50 border-slate-200 dark:bg-slate-900/50 dark:border-slate-700/50"}`}>
                {q.easy && (
                  <div className="space-y-1">
                    <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-emerald-600 dark:text-emerald-400"}`}>
                      <span>🟢</span> {t("practice.tipEasy")}
                    </div>
                    <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={q.easy} />
                  </div>
                )}
                {q.keywords && (
                  <div className="space-y-1">
                    <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-amber-600 dark:text-amber-400"}`}>
                      <span>🔑</span> {t("practice.tipKeywords")}
                    </div>
                    <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={q.keywords} />
                  </div>
                )}
                {q.memory && (
                  <div className="space-y-1">
                    <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-blue-600 dark:text-blue-400"}`}>
                      <span>🧠</span> {t("practice.tipMemory")}
                    </div>
                    <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={q.memory} />
                  </div>
                )}
              </div>
            )}
        </div>
      )
    }

    return (
      <div key={qKey} className="mb-6 leading-8">
        <div className="flex items-start">
          <span className={`font-bold mr-2 mt-1.5 ${"text-muted-foreground"}`}>
            {index + 1}.
          </span>
          <div className="flex-1 items-center flex-wrap mt-1 break-words w-full whitespace-pre-wrap">
            {parts.map((part, i) => (
              <span key={i}>
                {part}
                {i < parts.length - 1 && (
                  <span className="inline-flex items-center align-middle relative">
                    {optionsToUse.length > 0 ? (
                      <Popover
                        open={openPopoverId === qKey}
                        onOpenChange={(open) => {
                          if (!isSubmitted) setOpenPopoverId(open ? qKey : null)
                        }}
                      >
                        <PopoverTrigger asChild>
                          <button
                            className={inputClass}
                            disabled={isSubmitted}
                            onDragOver={(e) => {
                              if (!isSubmitted) e.preventDefault()
                            }}
                            onDrop={(e) => {
                              if (isSubmitted) return
                              e.preventDefault()
                              const droppedData = e.dataTransfer.getData("text/plain")
                              if (droppedData) {
                                handleAnswerChange(qKey, droppedData)
                              }
                            }}
                          >
                            <span className="truncate max-w-[150px]">{userAnswer || t("readingPractice.selectPlaceholder")}</span>
                            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[250px] p-0" align="start">
                          <Command filter={(value, search) => {
                            if (value.toLowerCase().includes(search.toLowerCase())) return 1
                            return 0
                          }}>
                            <CommandInput placeholder={t("readingPractice.searchOptions")} />
                            <CommandList className="max-h-[160px] md:max-h-[300px]">
                              <CommandEmpty>{t("readingPractice.noOption")}</CommandEmpty>
                              <CommandGroup>
                                {optionsToUse.map((opt) => (
                                  <CommandItem
                                    key={opt}
                                    value={opt}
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
                        className={textInputClass}
                        value={userAnswer}
                        onChange={(e) => handleAnswerChange(qKey, e.target.value)}
                        disabled={isSubmitted}
                        placeholder="..."
                        onDragOver={(e) => {
                          if (!isSubmitted) e.preventDefault()
                        }}
                        onDrop={(e) => {
                          if (isSubmitted) return
                          e.preventDefault()
                          const droppedData = e.dataTransfer.getData("text/plain")
                          if (droppedData) {
                            handleAnswerChange(qKey, droppedData)
                          }
                        }}
                      />
                    )}

                    {isSubmitted && isCorrect && <CheckCircle2 className="w-5 h-5 text-green-500 inline ml-2" />}
                    {isSubmitted && isIncorrect && <XCircle className="w-5 h-5 text-red-500 inline ml-2" />}
                  </span>
                )}
              </span>
            ))}
            {isSubmitted && isIncorrect && (
              <div className={`mt-2 text-sm px-3 py-2 rounded-md inline-block w-full ${"bg-red-50 text-red-700 border border-red-100 dark:bg-red-900/20 dark:text-red-400 dark:border dark:border-red-900/50"}`}>
                {t("practice.correctAnswerLabel")} <span className="font-semibold"><SafeHtml html={q.answer} /></span>
              </div>
            )}
            {isSubmitted && (q.easy || q.keywords || q.memory) && (
              <div className={`mt-4 ${parts.length > 1 ? "" : "ml-8"} text-left space-y-3 p-4 rounded-xl border ${"bg-slate-50 border-slate-200 dark:bg-slate-900/50 dark:border-slate-700/50"}`}>
                {q.easy && (
                  <div className="space-y-1">
                    <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-emerald-600 dark:text-emerald-400"}`}>
                      <span>🟢</span> {t("practice.tipEasy")}
                    </div>
                    <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={q.easy} />
                  </div>
                )}
                {q.keywords && (
                  <div className="space-y-1">
                    <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-amber-600 dark:text-amber-400"}`}>
                      <span>🔑</span> {t("practice.tipKeywords")}
                    </div>
                    <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={q.keywords} />
                  </div>
                )}
                {q.memory && (
                  <div className="space-y-1">
                    <div className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${"text-blue-600 dark:text-blue-400"}`}>
                      <span>🧠</span> {t("practice.tipMemory")}
                    </div>
                    <SafeHtml as="div" className={`text-sm ${"text-slate-700 dark:text-slate-300"}`} html={q.memory} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  const globalOptionsPanel = unusedGlobalOptions.length > 0 ? (
    <div className={`flex-shrink-0 p-4 md:p-6 ${!isMobile ? 'border-b z-10 shadow-sm sticky top-[80px]' : 'mb-2'} ${"bg-[#f8fcf8]/95 border-emerald-100 dark:bg-slate-800/95 dark:border-slate-700"} backdrop-blur-sm`}>
      <div className={`border-2 rounded-xl p-4 md:p-5 ${"border-emerald-600/30 bg-white dark:border-emerald-700/50 dark:bg-emerald-950/20"}`}>
        <h4 className={`text-xs md:text-sm font-bold uppercase tracking-wider mb-3 md:mb-4 ${"text-emerald-700 dark:text-emerald-500"}`}>
          {t("readingPractice.availableOptions")} <span className="text-[10px] md:text-xs font-normal opacity-70 ml-2 hidden sm:inline">{t("readingPractice.dragHint")}</span>
        </h4>
        <div className="flex flex-wrap gap-x-4 gap-y-3 md:gap-x-6 md:gap-y-4">
          {unusedGlobalOptions.map((opt, i) => (
            <div
              key={i}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", opt)
                e.dataTransfer.effectAllowed = "copy"
              }}
              className={`cursor-grab active:cursor-grabbing px-2.5 py-1 md:px-3 md:py-1.5 rounded-md text-xs md:text-sm font-medium transition-all ${"bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 shadow-sm dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border dark:border-slate-700"
                }`}
            >
              {opt}
            </div>
          ))}
        </div>
      </div>
    </div>
  ) : null;

  const passageContent = (
    <div className={`p-4 md:p-8 ${!isMobile ? 'h-full overflow-y-auto' : ''} ${!isMobile ? ("border-r border-gray-200 bg-white dark:border-r dark:border-slate-700 dark:bg-slate-900") : ""}`}>
      <h2 className="text-2xl md:text-3xl font-bold mb-6 md:mb-8 font-serif leading-tight">{currentPassage.header}</h2>
      <div className={`prose max-w-none font-serif leading-loose text-base md:text-lg break-words w-full whitespace-pre-wrap ${"text-gray-800 dark:prose-invert dark:text-slate-300"}`}>
        {currentPassage.content.split('[blank]').map((part, i, arr) => (
          <span key={i}>
            {part}
            {i < arr.length - 1 && <span>_____</span>}
          </span>
        ))}
      </div>
    </div>
  );

  const questionsListContent = (
    <div className={`p-4 md:p-8 ${!isMobile ? 'flex-1' : ''}`}>
      <Card className={`border-0 shadow-none bg-transparent ${"dark:text-slate-200"}`}>
        <CardContent className="p-0">
          <div className="space-y-4">
            {currentPassage.questions.map((q, idx) => renderQuestion(q, idx))}
          </div>

          <div className="mt-8 md:mt-12 flex flex-col gap-4 md:gap-6">
            {isSubmitted && (
              <div className={`p-4 md:p-6 rounded-xl text-center font-bold text-xl md:text-2xl ${"bg-white border-2 border-emerald-100 shadow-md text-emerald-900 dark:bg-slate-700 dark:text-white"
                }`}>
                {t("readingPractice.score", { score: calculateScore(), total: currentPassage.questions.length })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 md:gap-4">
              {!isSubmitted ? (
                <div className="flex flex-col w-full gap-3">
                  {submitError !== null && (
                    <div className={`p-4 rounded-xl text-center text-sm font-semibold flex items-center justify-center gap-2 ${"bg-red-50 text-red-700 border border-red-200 dark:bg-red-900/40 dark:text-red-300 dark:border dark:border-red-800"}`}>
                      <XCircle className="w-5 h-5 shrink-0" />
                      <span>{t("readingPractice.unanswered", { count: submitError })}</span>
                    </div>
                  )}
                  <Button onClick={handleSubmit} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-5 md:py-6 text-base md:text-lg rounded-xl shadow-md transition-transform active:scale-[0.98]">
                    {t("readingPractice.submit")}
                  </Button>
                </div>
              ) : (
                <Button
                  onClick={() => {
                    // A new try: its attempt is timed from now.
                    passageStartRef.current = Date.now()
                    setAnswers({})
                    setIsSubmitted(false)
                    setSubmitError(null)
                  }}
                  variant="outline"
                  className={`flex-1 py-5 md:py-6 text-base md:text-lg rounded-xl border-2 ${"hover:bg-gray-50 border-gray-200 dark:bg-slate-700 dark:border-slate-600 dark:hover:bg-slate-600"}`}
                >
                  {t("readingPractice.tryAgain")}
                </Button>
              )}
            </div>

            <div className="flex gap-4 mt-6 md:mt-8 pt-6 md:pt-8 border-t border-gray-200 dark:border-slate-700">
              <Button
                variant="ghost"
                onClick={handlePrev}
                disabled={currentPassageIndex === 0}
                className={`rounded-lg flex-1 sm:flex-none ${"hover:bg-gray-200 dark:hover:bg-slate-700"}`}
              >
                <ArrowLeft className="w-4 h-4 mr-2" /> <span className="hidden sm:inline">{t("readingPractice.previousPassage")}</span><span className="sm:hidden">{t("readingPractice.previousShort")}</span>
              </Button>
              <div className="hidden sm:block flex-1"></div>
              <Button
                variant="ghost"
                onClick={handleNext}
                disabled={currentPassageIndex === passages.length - 1}
                className={`rounded-lg flex-1 sm:flex-none ${"hover:bg-gray-200 dark:hover:bg-slate-700"}`}
              >
                <span className="hidden sm:inline">{t("readingPractice.nextPassage")}</span><span className="sm:hidden">{t("common.next")}</span> <ArrowLeft className="w-4 h-4 ml-2 rotate-180" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className={`flex flex-col ${!isMobile ? "min-h-screen" : "min-h-full"} ${"bg-background text-foreground"}`}>
      {/* Header */}
      <header
        className={`flex-shrink-0 flex items-center justify-between p-3 md:p-4 border-b ${"bg-white border-gray-200 dark:bg-slate-900 dark:border-slate-700"
          }`}
      >
        <div className="flex items-center gap-2 md:gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={onBack}
            className={"hover:bg-gray-100 dark:hover:bg-slate-800 dark:text-slate-300"}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          {onOpenMobileSidebar && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenMobileSidebar}
              className={`md:hidden ${"hover:bg-gray-100 dark:hover:bg-slate-800 dark:text-slate-300"}`}
            >
              <Menu className="w-5 h-5" />
            </Button>
          )}
          <h1 className="text-lg md:text-xl font-bold font-serif hidden sm:block">{t("readingPractice.title")}</h1>
        </div>

        <div className="flex items-center gap-4">
          <div className={`text-xs md:text-sm font-medium ${"text-muted-foreground"}`}>
            {t("readingPractice.passageOf", { current: currentPassageIndex + 1, total: passages.length })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className={`flex flex-col flex-1`}>
        {isMobile ? (
          <div className="flex flex-col flex-1 w-full pb-10">
            {globalOptionsPanel}
            <div className={"bg-white dark:bg-slate-900/50"}>
              {passageContent}
            </div>
            <div className={`mt-2 border-t border-gray-200 dark:border-slate-700/50 ${"bg-gray-50 dark:bg-slate-800/50"}`}>
              {questionsListContent}
            </div>
          </div>
        ) : (
          <div className="flex flex-row flex-1 w-full items-start">
            <div className="flex-1 w-1/2 sticky top-[80px] h-[calc(100vh-80px)] supports-[height:100dvh]:h-[calc(100dvh-80px)] overflow-hidden">
              {passageContent}
            </div>
            <div className="flex-1 w-1/2 min-h-[calc(100vh-80px)] supports-[height:100dvh]:min-h-[calc(100dvh-80px)]">
               <div className={`w-full h-full relative flex flex-col ${"bg-[#f8fcf8] dark:bg-slate-800"}`}>
                 {globalOptionsPanel}
                 {questionsListContent}
               </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
