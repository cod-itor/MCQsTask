import { useState, useEffect, useId } from "react"
import { Button } from "@/components/ui/button"
import { AlertCircle, Check, WandSparkles } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import type { ReadingPassage } from "@/lib/types"
import { useT } from "@/lib/i18n/client"

interface ReadingJSONEditorProps {
  passages: ReadingPassage[]
  onChange: (passages: ReadingPassage[]) => void
  darkMode: boolean
}

export function ReadingJSONEditor({ passages, onChange }: ReadingJSONEditorProps) {
  const t = useT()
  const INVALID_JSON = t("readingEditor.jsonInvalid")
  const [jsonText, setJsonText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const id = useId()

  useEffect(() => {
    // Only update if the text is empty or matches previous state to avoid losing unapplied edits
    const formatted = JSON.stringify(passages, null, 2)
    if (!jsonText || error === null) {
      setJsonText(formatted)
    }
  }, [passages])

  const handleApply = () => {
    try {
      const parsed = JSON.parse(jsonText)

      // Basic validation
      if (!Array.isArray(parsed)) {
        throw new Error(t("readingEditor.jsonNotArray"))
      }

      // Every passage needs a unique id: the visual editor edits and deletes by id.
      const usedIds = new Set<string>()
      const withIds = parsed.map((item: any, index: number) => {
        let id = item && typeof item.id === "string" && item.id ? item.id : passages[index]?.id
        if (!id || usedIds.has(id)) id = crypto.randomUUID()
        usedIds.add(id)
        return item && id === item.id ? item : { ...item, id }
      })

      onChange(withIds)
      setError(null)
      toast.success(t("readingEditor.jsonApplied"))
    } catch (err) {
      setError(err instanceof SyntaxError ? INVALID_JSON : err instanceof Error ? err.message : INVALID_JSON)
    }
  }

  const handleFormat = () => {
    try {
      const parsed = JSON.parse(jsonText)
      setJsonText(JSON.stringify(parsed, null, 2))
      setError(null)
    } catch {
      setError(t("readingEditor.jsonCantFormat"))
    }
  }

  return (
    <section className="rounded-xl border bg-card p-4 shadow-xs sm:p-6" aria-labelledby={`${id}-title`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-base font-semibold">
            {t("readingEditor.jsonTitle")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("readingEditor.jsonDescription")}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" onClick={handleFormat} className="h-11 flex-1 sm:flex-none md:h-9">
            <WandSparkles aria-hidden="true" />
            {t("readingEditor.jsonFormat")}
          </Button>
          <Button
            onClick={handleApply}
            className="h-11 flex-1 bg-emerald-700 text-white hover:bg-emerald-800 sm:flex-none md:h-9"
          >
            <Check aria-hidden="true" />
            {t("readingEditor.jsonApply")}
          </Button>
        </div>
      </div>

      <div id={`${id}-status`} aria-live="polite">
        {error && (
          <p className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive dark:text-red-300">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{error}</span>
          </p>
        )}
      </div>

      <label htmlFor={`${id}-input`} className="sr-only">
        {t("readingEditor.jsonLabel")}
      </label>
      <textarea
        id={`${id}-input`}
        value={jsonText}
        onChange={(e) => {
          setJsonText(e.target.value)
          setError(null)
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-status`}
        className={cn(
          "mt-4 block h-[600px] max-h-[70vh] w-full resize-y rounded-lg border border-input bg-background p-4 font-mono text-sm text-foreground transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 supports-[height:100dvh]:max-h-[70dvh] dark:bg-input/30",
          error && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20"
        )}
        spellCheck={false}
      />
    </section>
  )
}
