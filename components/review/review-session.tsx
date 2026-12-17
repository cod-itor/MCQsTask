"use client"

import Link from "next/link"
import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, CheckCircle2, PartyPopper, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SafeHtml } from "@/components/safe-html"
import { submitReviewAnswer, type ReviewCard } from "@/lib/actions/review"
import { useAttemptSaver } from "@/lib/progress/use-attempt-saver"
import { useT } from "@/lib/i18n/client"
import { cn } from "@/lib/utils"

/** Practice-style review of due questions across all sets. */
export function ReviewSession({ cards }: { cards: ReviewCard[] }) {
  const t = useT()
  const router = useRouter()
  const saveAttempt = useAttemptSaver()
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<Record<number, number>>({})
  const [finished, setFinished] = useState(false)
  const startedAtRef = useRef(0)
  const savedRef = useRef(false)

  if (cards.length === 0) {
    return (
      <div className="min-h-screen pt-24 md:pt-20">
        <div className="mx-auto w-full max-w-md px-4 py-10">
          <div className="rounded-2xl border border-dashed bg-card p-8 text-center">
            <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-7" aria-hidden="true" />
            </span>
            <h1 className="text-xl font-semibold">{t("review.empty.title")}</h1>
            <p className="mt-2 mb-6 text-sm text-pretty text-muted-foreground">{t("review.empty.body")}</p>
            <div className="flex flex-col justify-center gap-2 sm:flex-row">
              <Button asChild className="h-11 rounded-full px-6">
                <Link href="/mcqs">{t("review.empty.practice")}</Link>
              </Button>
              <Button asChild variant="outline" className="h-11 rounded-full px-6">
                <Link href="/progress">{t("nav.progress")}</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const card = cards[index]
  const choice = picked[index]
  const answered = choice !== undefined
  const correctCount = cards.filter((c, i) => picked[i] === c.question.answer).length
  const answeredCount = Object.keys(picked).length

  const pick = (optionIndex: number) => {
    if (answered) return
    if (startedAtRef.current === 0) startedAtRef.current = Date.now()
    setPicked((prev) => ({ ...prev, [index]: optionIndex }))
    const correct = optionIndex === card.question.answer
    // Graded right away so progress is kept even if the session is left part-way.
    submitReviewAnswer(card.itemId, correct)
      .then((result) => {
        if (!result.ok) toast.error(t("review.gradeFailed"))
      })
      .catch(() => toast.error(t("review.gradeFailed")))
  }

  const finish = () => {
    setFinished(true)
    if (savedRef.current) return
    savedRef.current = true
    const results = cards
      .map((c, i) => (picked[i] === undefined ? null : { questionId: c.question.id, practiceSetId: c.practiceSetId, correct: picked[i] === c.question.answer }))
      .filter((r): r is NonNullable<typeof r> => r !== null)
    saveAttempt({
      practiceSetId: null,
      mode: "review",
      score: results.filter((r) => r.correct).length,
      total: results.length,
      durationMs: startedAtRef.current ? Math.max(0, Date.now() - startedAtRef.current) : 0,
      results,
    })
  }

  const next = () => {
    if (index < cards.length - 1) setIndex(index + 1)
    else finish()
  }

  if (finished) {
    return (
      <div className="min-h-screen pt-24 md:pt-20">
        <div className="mx-auto w-full max-w-md px-4 py-10">
          <div className="rounded-2xl border bg-card p-8 text-center">
            <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <PartyPopper className="size-7" aria-hidden="true" />
            </span>
            <h1 className="text-xl font-semibold">{t("review.done.title")}</h1>
            <p className="mt-2 mb-6 text-sm text-muted-foreground">
              {t("review.done.body", { correct: correctCount, total: answeredCount })}
            </p>
            <div className="flex flex-col justify-center gap-2 sm:flex-row">
              <Button className="h-11 rounded-full px-6" onClick={() => router.refresh()}>
                {t("review.done.more")}
              </Button>
              <Button asChild variant="outline" className="h-11 rounded-full px-6">
                <Link href="/progress">{t("nav.progress")}</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen pt-24 md:pt-20">
      <div className="mx-auto w-full max-w-2xl px-4 py-6 md:py-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight">{t("review.title")}</h1>
            <p className="truncate text-sm text-muted-foreground">
              {card.subjectName} · {card.setTitle}
            </p>
          </div>
          <span className="rounded-full bg-secondary px-3 py-1 text-sm font-medium tabular-nums" aria-live="polite">
            {t("review.counter", { current: index + 1, total: cards.length })}
          </span>
        </div>
        <div className="mb-6 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${(answeredCount / cards.length) * 100}%` }} />
        </div>

        <div className="rounded-2xl border bg-card p-5 md:p-6">
          <SafeHtml as="div" html={card.question.q} className="text-lg font-medium break-words whitespace-pre-wrap" />
          <div className="mt-5 grid gap-2.5" role="group" aria-label={t("review.options")}>
            {card.question.opts.map((opt, i) => {
              const isAnswer = i === card.question.answer
              const isChoice = i === choice
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => pick(i)}
                  disabled={answered}
                  aria-pressed={isChoice}
                  className={cn(
                    "flex min-h-12 w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                    !answered && "hover:bg-accent",
                    answered && isAnswer && "border-emerald-500 bg-emerald-500/10",
                    answered && isChoice && !isAnswer && "border-red-500 bg-red-500/10",
                    answered && !isAnswer && !isChoice && "opacity-60"
                  )}
                >
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold">
                    {answered && isAnswer ? <Check className="size-3.5" /> : answered && isChoice ? <X className="size-3.5" /> : String.fromCharCode(65 + i)}
                  </span>
                  <SafeHtml html={opt} className="min-w-0 break-words" />
                </button>
              )
            })}
          </div>

          {answered && (
            <div
              className={cn(
                "mt-5 rounded-xl p-4 text-sm",
                choice === card.question.answer ? "bg-emerald-500/10 text-emerald-900 dark:text-emerald-100" : "bg-red-500/10 text-red-900 dark:text-red-100"
              )}
              role="status"
            >
              <p className="font-semibold">{choice === card.question.answer ? t("review.correct") : t("review.incorrect")}</p>
              <p className="mt-1 text-xs opacity-80">
                {choice === card.question.answer ? t("review.correctHint") : t("review.incorrectHint")}
              </p>
              {card.question.explanation && <SafeHtml as="div" html={card.question.explanation} className="mt-2 whitespace-pre-wrap" />}
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-between gap-2">
          <Button variant="outline" className="h-11 rounded-full px-5" onClick={finish} disabled={answeredCount === 0}>
            {t("review.endSession")}
          </Button>
          <Button className="h-11 rounded-full px-6" onClick={next} disabled={!answered}>
            {index < cards.length - 1 ? t("common.next") : t("review.finish")}
          </Button>
        </div>
      </div>
    </div>
  )
}
