"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Check, Copy, Link2, Link2Off, Loader2, Share2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DialogError, ResponsiveDialog } from "@/components/ui/responsive-dialog"
import { createShareLink, disableShareLink, getShareLink } from "@/lib/actions/share"
import { useT } from "@/lib/i18n/client"

interface ShareDialogProps {
  setId: string | null
  setName: string
  onOpenChange: (open: boolean) => void
}

/** Create, copy or turn off a set's public read-only link. */
export function ShareDialog({ setId, setName, onOpenChange }: ShareDialogProps) {
  const t = useT()
  const [slug, setSlug] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [pending, setPending] = useState<"create" | "disable" | null>(null)
  const [copied, setCopied] = useState(false)
  const [loadError, setLoadError] = useState(false)
  // Failures show inside the dialog; it stays open to try again.
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!setId) return
    let cancelled = false
    setSlug(null)
    setCopied(false)
    setLoadError(false)
    setError(null)
    setLoading(true)
    getShareLink(setId)
      .then((link) => {
        if (!cancelled) setSlug(link?.slug ?? null)
      })
      .catch(() => {
        if (!cancelled) setLoadError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [setId])

  const url = slug && typeof window !== "undefined" ? `${window.location.origin}/s/${slug}` : ""

  const handleCreate = async () => {
    if (!setId) return
    setPending("create")
    setError(null)
    try {
      const link = await createShareLink(setId)
      setSlug(link.slug)
      setLoadError(false)
      toast.success(t("share.linkCreated"))
    } catch {
      setError(t("share.createFailed"))
    } finally {
      setPending(null)
    }
  }

  const handleDisable = async () => {
    if (!setId) return
    setPending("disable")
    setError(null)
    try {
      await disableShareLink(setId)
      setSlug(null)
      toast.success(t("share.linkDisabled"))
    } catch {
      setError(t("share.disableFailed"))
    } finally {
      setPending(null)
    }
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast.success(t("common.copied"))
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError(t("share.copyFailed"))
    }
  }

  return (
    <ResponsiveDialog
      open={!!setId}
      onOpenChange={onOpenChange}
      title={t("share.dialogTitle")}
      description={t("share.dialogBody", { name: setName })}
      icon={Share2}
      pending={pending !== null}
      footer={
        slug ? (
          <>
            <Button
              type="button"
              variant="outline"
              className="text-red-600 hover:bg-red-500/10 hover:text-red-600 dark:text-red-400"
              onClick={handleDisable}
              pending={pending === "disable"}
              pendingText={t("share.disabling")}
            >
              <Link2Off aria-hidden="true" />
              {t("share.disable")}
            </Button>
            <Button type="button" onClick={() => onOpenChange(false)} disabled={pending !== null}>
              {t("common.done")}
            </Button>
          </>
        ) : loading ? null : (
          <>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending !== null}>
              {t("common.cancel")}
            </Button>
            <Button type="button" onClick={handleCreate} pending={pending === "create"} pendingText={t("share.creating")}>
              <Link2 aria-hidden="true" />
              {t("share.create")}
            </Button>
          </>
        )
      }
    >
      {loading ? (
        <div className="flex h-20 items-center justify-center text-muted-foreground" role="status">
          <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          <span className="sr-only">{t("common.loading")}</span>
        </div>
      ) : slug ? (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              readOnly
              value={url}
              aria-label={t("share.linkLabel")}
              className="h-11 min-w-0 flex-1 bg-muted/50 font-mono text-xs md:h-10"
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button type="button" className="h-11 shrink-0 md:h-10" onClick={handleCopy} disabled={pending !== null}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? t("common.copied") : t("common.copy")}
            </Button>
          </div>
          <p className="text-xs text-pretty text-muted-foreground">{t("share.linkHint")}</p>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground">
          <Link2Off className="size-5 shrink-0" aria-hidden="true" />
          <p>{loadError ? t("share.loadFailed") : t("share.noLink")}</p>
        </div>
      )}
      <DialogError>{error}</DialogError>
    </ResponsiveDialog>
  )
}
