"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Download, Trash2, RotateCcw, MoreVertical } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";

interface EditorActionsMenuProps {
  onExport: () => void;
  onRollback: () => void;
  onClearAll: () => void;
  canRollback: boolean;
  hasMcqs: boolean;
  darkMode: boolean;
}

const destructiveAction =
  "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40";

export function EditorActionsMenu({
  onExport,
  onRollback,
  onClearAll,
  canRollback,
  hasMcqs,
}: EditorActionsMenuProps) {
  const t = useT();
  const [showClearDialog, setShowClearDialog] = useState(false);
  const [showRollbackDialog, setShowRollbackDialog] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            disabled={!hasMcqs}
            className="size-11 shrink-0 md:size-9"
            aria-label={t("editorShared.moreActions")}
            title={t("editorShared.moreActions")}
          >
            <MoreVertical aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuItem
            onClick={onExport}
            disabled={!hasMcqs}
            className="min-h-11 md:min-h-8"
          >
            <Download aria-hidden="true" />
            {t("editorShared.exportJson")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setShowRollbackDialog(true)}
            disabled={!canRollback}
            className="min-h-11 md:min-h-8"
          >
            <RotateCcw aria-hidden="true" />
            {t("editorShared.revertToLastSave")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setShowClearDialog(true)}
            disabled={!hasMcqs}
            className="min-h-11 md:min-h-8"
          >
            <Trash2 aria-hidden="true" />
            {t("editorShared.removeAllMenu")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Rollback confirmation */}
      <AlertDialog
        open={showRollbackDialog}
        onOpenChange={setShowRollbackDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("editorShared.revertTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("editorShared.revertBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onRollback();
                setShowRollbackDialog(false);
              }}
              className="h-11 md:h-9"
            >
              {t("editorShared.revertConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Clear all confirmation */}
      <AlertDialog open={showClearDialog} onOpenChange={setShowClearDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("editorShared.clearTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("editorShared.clearBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onClearAll();
                setShowClearDialog(false);
              }}
              className={`h-11 md:h-9 ${destructiveAction}`}
            >
              {t("editorShared.clearConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
