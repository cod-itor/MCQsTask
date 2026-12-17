"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"
import { Folder, Loader2, MoreHorizontal, Pencil, Star, Trash2 } from "lucide-react"
import { useSubjects } from "@/lib/subject-context"
import type { Subject } from "@/lib/types"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { truncateName } from "@/lib/utils"
import { useT } from "@/lib/i18n/client"
import { OfflineError } from "@/lib/offline/require-online"

interface SubjectItemProps {
  subject: Subject
  isActive: boolean
  onClick: () => void
  darkMode: boolean
}

export default function SubjectItem({ subject, isActive, onClick, darkMode }: SubjectItemProps) {
  const t = useT()
  const { toggleFavorite, renameSubject, deleteSubject, mcqSets, readingSets, listeningSets } = useSubjects()
  const [isRenaming, setIsRenaming] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  // Rename or favourite waiting for the server: the row shows a spinner and is disabled.
  const [pendingAction, setPendingAction] = useState<"rename" | "favorite" | null>(null)
  // The new name, shown while the rename is saving (reverts if it fails).
  const [pendingName, setPendingName] = useState<string | null>(null)
  const [newName, setNewName] = useState(subject.name)
  // Enter and the following blur both end renaming: only handle it once.
  const renameDoneRef = useRef(true)
  // Keep focus in the rename field instead of returning it to the menu button.
  const keepFocusRef = useRef(false)

  const startRename = () => {
    setNewName(subject.name)
    renameDoneRef.current = false
    keepFocusRef.current = true
    setIsRenaming(true)
  }

  const handleRename = async () => {
    if (renameDoneRef.current) return
    renameDoneRef.current = true
    setIsRenaming(false)
    const trimmed = newName.trim()
    if (!trimmed) {
      // Keep the old name, but say why nothing changed.
      setNewName(subject.name)
      toast.error(t("subjectItem.nameRequired"))
      return
    }
    if (trimmed === subject.name) return
    setPendingAction("rename")
    setPendingName(trimmed)
    try {
      await renameSubject(subject.id, trimmed)
      toast.success(t("subjectItem.renamed", { name: truncateName(trimmed) }))
    } catch (err) {
      toast.error(err instanceof OfflineError ? err.message : t("subjectItem.renameFailed"))
    } finally {
      setPendingAction(null)
      setPendingName(null)
    }
  }

  const handleToggleFavorite = async () => {
    if (pendingAction) return
    setPendingAction("favorite")
    const wasFavorite = subject.isFavorite
    try {
      await toggleFavorite(subject.id)
      toast.success(t(wasFavorite ? "subjectItem.favoriteRemoved" : "subjectItem.favoriteAdded"))
    } catch (err) {
      toast.error(err instanceof OfflineError ? err.message : t("subjectItem.favoriteFailed"))
    } finally {
      setPendingAction(null)
    }
  }

  const isBusy = pendingAction !== null

  const handleDelete = async () => {
    setIsDeleting(true)
    try {
      await deleteSubject(subject.id)
      setShowDeleteModal(false)
      toast.success(t("subjectItem.deleted", { name: truncateName(subject.name) }))
    } catch (err) {
      toast.error(err instanceof OfflineError ? err.message : t("subjectItem.deleteFailed"))
    } finally {
      setIsDeleting(false)
    }
  }

  const fileCount = (mcqSets[subject.id]?.length || 0) + (readingSets[subject.id]?.length || 0) + (listeningSets[subject.id]?.length || 0)

  return (
    <div
      aria-busy={isBusy || undefined}
      className={`group relative rounded-lg transition-colors ${
        isActive ? "bg-primary/10 text-foreground" : "text-foreground hover:bg-accent"
      }`}
    >
      <div className="flex items-center gap-0.5 pr-1">
          {isRenaming ? (
            <div className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2">
            <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              autoFocus
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onBlur={handleRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleRename()
                if (e.key === "Escape") {
                  renameDoneRef.current = true
                  setNewName(subject.name)
                  setIsRenaming(false)
                }
              }}
              aria-label={t("subjectItem.nameLabel")}
              maxLength={200}
              className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
            </div>
          ) : (
            <button
              type="button"
              onClick={onClick}
              aria-current={isActive ? "true" : undefined}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {isBusy ? (
                <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Folder
                  className={`size-4 shrink-0 ${isActive ? "text-primary" : "text-muted-foreground"}`}
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm font-medium ${isBusy ? "text-muted-foreground" : ""}`}>
                  {pendingName ?? subject.name}
                </span>
                {isBusy ? (
                  <span className="sr-only">
                    {pendingAction === "rename" ? t("subjectItem.renaming") : t("subjectItem.updatingFavorites")}
                  </span>
                ) : null}
                <span className="block text-xs text-muted-foreground">
                  {t("subjectItem.fileCount", { count: fileCount })}
                </span>
              </span>
            </button>
          )}

        {/* Favourite: one tap, no menu. Always shown for favourites and on touch screens. */}
        {!isRenaming && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              void handleToggleFavorite()
            }}
            disabled={isBusy}
            aria-pressed={subject.isFavorite}
            aria-label={t(subject.isFavorite ? "subjectItem.removeFavoriteFor" : "subjectItem.addFavoriteFor", { name: subject.name })}
            title={subject.isFavorite ? t("subjectItem.removeFavorite") : t("subjectItem.addFavorite")}
            className={`flex size-11 shrink-0 items-center justify-center rounded-md transition-[color,opacity] hover:bg-background focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 md:size-8 ${
              subject.isFavorite
                ? "text-amber-500"
                : `text-muted-foreground hover:text-foreground ${isActive ? "" : "md:opacity-0 md:group-hover:opacity-100"}`
            }`}
          >
            <Star className={`size-4 ${subject.isFavorite ? "fill-amber-400 text-amber-400" : ""}`} aria-hidden="true" />
          </button>
        )}

        {/* Menu (clicks here must not select the subject) */}
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={isBusy}
                aria-label={t("subjectItem.optionsFor", { name: subject.name })}
                className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 md:size-8"
              >
                <MoreHorizontal className="size-4" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              onCloseAutoFocus={(e) => {
                if (keepFocusRef.current) {
                  e.preventDefault()
                  keepFocusRef.current = false
                }
              }}
              className="w-44"
            >
              <DropdownMenuItem
                onSelect={handleToggleFavorite}
              >
                <Star className={subject.isFavorite ? "fill-amber-400 text-amber-400" : ""} aria-hidden="true" />
                {subject.isFavorite ? t("subjectItem.removeFavorite") : t("subjectItem.addFavorite")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={startRename}
              >
                <Pencil aria-hidden="true" />
                {t("common.rename")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => setShowDeleteModal(true)}
                variant="destructive"
              >
                <Trash2 aria-hidden="true" />
                {t("common.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div onClick={(e) => e.stopPropagation()}>
        <AlertDialog open={showDeleteModal} onOpenChange={(open) => !isDeleting && setShowDeleteModal(open)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("subjectItem.deleteTitle")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("subjectItem.deleteDescription", { name: subject.name })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>
                {t("common.cancel")}
              </AlertDialogCancel>
              <Button variant="destructive" onClick={handleDelete} pending={isDeleting} pendingText={t("common.deleting")}>
                {t("subjectItem.deleteConfirm")}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}
