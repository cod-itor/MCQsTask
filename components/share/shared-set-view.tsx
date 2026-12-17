"use client"

import Link from "next/link"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { BookOpen, Download, Headphones, Link2Off, ListChecks, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SafeHtml } from "@/components/safe-html"
import { importSharedSet } from "@/lib/actions/share"
import type { SharedPreview } from "@/lib/share/queries"
import { useSubjects } from "@/lib/subject-context"
import { useT } from "@/lib/i18n/client"
import type { MessageKey } from "@/lib/i18n/translate"
import { truncateName } from "@/lib/utils"

const TYPE_INFO: Record<SharedPreview["type"], { icon: typeof ListChecks; label: MessageKey; count: MessageKey }> = {
  mcq: { icon: ListChecks, label: "share.type.mcq", count: "share.count.questions" },
  reading: { icon: BookOpen, label: "share.type.reading", count: "share.count.questions" },
  listening: { icon: Headphones, label: "share.type.listening", count: "share.count.words" },
}

export function LinkUnavailable() {
  const t = useT()
  return (
    <div className="min-h-screen pt-24 md:pt-20">
      <div className="mx-auto w-full max-w-md px-4 py-10">
        <div className="rounded-2xl border border-dashed bg-card p-8 text-center">
          <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <Link2Off className="size-7" aria-hidden="true" />
          </span>
          <h1 className="text-xl font-semibold">{t("share.unavailable.title")}</h1>
          <p className="mt-2 mb-6 text-sm text-pretty text-muted-foreground">{t("share.unavailable.body")}</p>
          <Button asChild className="h-11 rounded-full px-6">
            <Link href="/home">{t("share.unavailable.home")}</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}

export function SharedSetView({ slug, preview, isLoggedIn }: { slug: string; preview: SharedPreview; isLoggedIn: boolean }) {
  const t = useT()
  const info = TYPE_INFO[preview.type]
  const Icon = info.icon
  const shown = preview.type === "reading" ? preview.items.reduce((n, p) => n + p.questions.length, 0) : preview.items.length

  return (
    <div className="min-h-screen pt-24 md:pt-20">
      <div className="mx-auto w-full max-w-2xl px-4 py-6 md:py-10">
        <p className="text-sm font-medium text-muted-foreground">{t("share.sharedWithYou")}</p>
        <h1 className="mt-1 text-[clamp(1.5rem,2vw+1rem,2.25rem)] leading-tight font-bold tracking-tight break-words">{preview.title}</h1>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          <li className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">
            <Icon className="size-4" aria-hidden="true" />
            {t(info.label)}
          </li>
          <li className="rounded-full bg-secondary px-3 py-1 font-medium text-muted-foreground">{t(info.count, { count: preview.count })}</li>
          {preview.type === "reading" && (
            <li className="rounded-full bg-secondary px-3 py-1 font-medium text-muted-foreground">{t("share.count.passages", { count: preview.passages })}</li>
          )}
        </ul>

        <ImportPanel slug={slug} isLoggedIn={isLoggedIn} />

        <section className="mt-6">
          <h2 className="mb-3 text-base font-semibold">{t("share.preview")}</h2>
          {shown === 0 ? (
            <p className="rounded-2xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">{t("share.previewEmpty")}</p>
          ) : (
            <ol className="space-y-3">
              {preview.type === "mcq" &&
                preview.items.map((item, i) => (
                  <li key={i} className="rounded-2xl border bg-card p-4">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">{t("share.questionN", { n: i + 1 })}</p>
                    <SafeHtml as="div" html={item.q} className="font-medium break-words whitespace-pre-wrap" />
                    <ul className="mt-3 grid gap-1.5 text-sm">
                      {item.opts.map((opt, j) => (
                        <li key={j} className="flex gap-2 rounded-lg bg-secondary/60 px-3 py-2">
                          <span className="font-semibold text-muted-foreground">{String.fromCharCode(65 + j)}.</span>
                          <SafeHtml html={opt} className="min-w-0 break-words" />
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              {preview.type === "reading" &&
                preview.items.map((passage, i) => (
                  <li key={i} className="rounded-2xl border bg-card p-4">
                    <SafeHtml as="h3" html={passage.header} className="font-semibold break-words" />
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                      {passage.questions.map((q, j) => (
                        <li key={j}>
                          <SafeHtml html={q.replaceAll("[blank]", "_____")} className="break-words" />
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              {preview.type === "listening" &&
                preview.items.map((item, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-2xl border bg-card p-3">
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.imageUrl} alt="" loading="lazy" className="size-14 shrink-0 rounded-lg border object-cover" />
                    ) : (
                      <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                        <Headphones className="size-5" aria-hidden="true" />
                      </span>
                    )}
                    <SafeHtml html={item.q} className="min-w-0 font-medium break-words" />
                  </li>
                ))}
            </ol>
          )}
          {preview.count > shown && <p className="mt-3 text-center text-sm text-muted-foreground">{t("share.andMore", { count: preview.count - shown })}</p>}
        </section>
      </div>
    </div>
  )
}

function ImportPanel({ slug, isLoggedIn }: { slug: string; isLoggedIn: boolean }) {
  const t = useT()
  const router = useRouter()
  const { subjects, createSubject, setActiveSubject } = useSubjects()
  const [subjectId, setSubjectId] = useState<string>("")
  const [pending, setPending] = useState(false)
  const [importedTo, setImportedTo] = useState<string | null>(null)

  if (!isLoggedIn) {
    const next = encodeURIComponent(`/s/${slug}`)
    return (
      <div className="mt-6 flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">{t("share.signInToImport")}</p>
        <Button asChild className="h-11 shrink-0 rounded-full px-6">
          <Link href={`/login?next=${next}`}>
            <Download className="size-4" aria-hidden="true" />
            {t("share.importCta")}
          </Link>
        </Button>
      </div>
    )
  }

  if (importedTo) {
    return (
      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between" role="status">
        <p className="text-sm font-medium">{t("share.imported", { subject: truncateName(importedTo) })}</p>
        <Button asChild variant="outline" className="h-11 shrink-0 rounded-full px-6">
          <Link href="/mcqs">{t("share.openDashboard")}</Link>
        </Button>
      </div>
    )
  }

  const selected = subjectId || subjects[0]?.id || ""

  const handleImport = async () => {
    setPending(true)
    try {
      let targetId = selected
      let targetName = subjects.find((s) => s.id === targetId)?.name ?? ""
      if (!targetId) {
        targetName = t("share.defaultSubject")
        targetId = await createSubject(targetName)
      }
      const result = await importSharedSet(slug, targetId)
      if (!result.ok) {
        if (result.error === "signin") {
          router.push(`/login?reason=session_expired&next=${encodeURIComponent(`/s/${slug}`)}`)
          return
        }
        toast.error(result.error === "unavailable" ? t("share.unavailable.title") : t("share.importFailed"))
        return
      }
      setActiveSubject(targetId)
      setImportedTo(targetName)
      toast.success(t("share.imported", { subject: truncateName(targetName) }))
      // Pull the new set into the dashboard.
      router.refresh()
    } catch {
      toast.error(t("share.importFailed"))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mt-6 rounded-2xl border bg-card p-4">
      <p className="mb-3 text-sm font-medium">{t("share.importTitle")}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        {subjects.length > 0 ? (
          <Select value={selected} onValueChange={setSubjectId} disabled={pending}>
            <SelectTrigger className="h-11 w-full sm:flex-1" aria-label={t("share.pickSubject")}>
              <SelectValue placeholder={t("share.pickSubject")} />
            </SelectTrigger>
            <SelectContent>
              {subjects.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {truncateName(s.name, 60)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="flex-1 self-center text-sm text-muted-foreground">{t("share.noSubjects", { name: t("share.defaultSubject") })}</p>
        )}
        <Button className="h-11 shrink-0 rounded-full px-6" onClick={handleImport} disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
          {pending ? t("share.importing") : t("share.import")}
        </Button>
      </div>
    </div>
  )
}
