"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Check, Copy, Link2, Link2Off, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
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

  useEffect(() => {
    if (!setId) return
    let cancelled = false
    setSlug(null)
    setCopied(false)
    setLoadError(false)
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
    try {
      const link = await createShareLink(setId)
      setSlug(link.slug)
      setLoadError(false)
      toast.success(t("share.linkCreated"))
    } catch {
      toast.error(t("share.createFailed"))
    } finally {
      setPending(null)
    }
  }

  const handleDisable = async () => {
    if (!setId) return
    setPending("disable")
    try {
      await disableShareLink(setId)
      setSlug(null)
      toast.success(t("share.linkDisabled"))
    } catch {
      toast.error(t("share.disableFailed"))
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
      toast.error(t("share.copyFailed"))
    }
  }

  return (
    <Dialog open={!!setId} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("share.dialogTitle")}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{t("share.dialogBody", { name: setName })}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex h-24 items-center justify-center text-muted-foreground">
            <Loader2 className="size-5 animate-spin" aria-label={t("common.loading")} />
          </div>
        ) : slug ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input readOnly value={url} aria-label={t("share.linkLabel")} className="h-11 min-w-0 flex-1 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <Button className="h-11 shrink-0" onClick={handleCopy}>
                {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                {copied ? t("common.copied") : t("common.copy")}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{t("share.linkHint")}</p>
            <Button variant="outline" className="h-11 w-full text-red-600 hover:bg-red-500/10 hover:text-red-600 dark:text-red-400" onClick={handleDisable} disabled={pending !== null}>
              {pending === "disable" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Link2Off className="size-4" aria-hidden="true" />}
              {pending === "disable" ? t("share.disabling") : t("share.disable")}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {loadError && <p className="text-sm text-red-600 dark:text-red-400">{t("share.loadFailed")}</p>}
            <p className="text-sm text-muted-foreground">{t("share.noLink")}</p>
            <Button className="h-11 w-full" onClick={handleCreate} disabled={pending !== null}>
              {pending === "create" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
              {pending === "create" ? t("share.creating") : t("share.create")}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
