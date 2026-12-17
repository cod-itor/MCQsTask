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
import { Braces, Download, LayoutList, Trash2, RotateCcw, MoreVertical, Upload } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";

interface EditorActionsMenuProps {
  onExport: () => void;
  onRollback: () => void;
  onClearAll: () => void;
  canRollback: boolean;
  hasMcqs: boolean;
  darkMode: boolean;
  /** Opens the import panel. */
  onImport?: () => void;
  /** Visual / JSON switch (shown in the menu on small screens, where the top bar has no room). */
  view?: "visual" | "json";
  onViewChange?: (view: "visual" | "json") => void;
}

const destructiveAction =
  "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40";

export function EditorActionsMenu({
  onExport,
  onRollback,
  onClearAll,
  canRollback,
  hasMcqs,
  onImport,
  view,
  onViewChange,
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
            className="size-11 shrink-0 lg:size-9"
            aria-label={t("editorShared.moreActions")}
            title={t("editorShared.moreActions")}
          >
            <MoreVertical aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          {onImport && (
            <DropdownMenuItem onClick={onImport} className="min-h-11 lg:min-h-8">
              <Upload aria-hidden="true" />
              {t("editorUi.importMenu")}
            </DropdownMenuItem>
          )}
          {onViewChange && view && (
            <DropdownMenuItem
              onClick={() => onViewChange(view === "json" ? "visual" : "json")}
              disabled={!hasMcqs}
              className="min-h-11 md:hidden"
            >
              {view === "json" ? <LayoutList aria-hidden="true" /> : <Braces aria-hidden="true" />}
              {view === "json" ? t("editorUi.switchToVisual") : t("editorUi.switchToJson")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={onExport}
            disabled={!hasMcqs}
            className="min-h-11 lg:min-h-8"
          >
            <Download aria-hidden="true" />
            {t("editorShared.exportJson")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setShowRollbackDialog(true)}
            disabled={!canRollback}
            className="min-h-11 lg:min-h-8"
          >
            <RotateCcw aria-hidden="true" />
            {t("editorShared.revertToLastSave")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setShowClearDialog(true)}
            disabled={!hasMcqs}
            className="min-h-11 lg:min-h-8"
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
            <AlertDialogCancel className="h-11 lg:h-9">{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onRollback();
                setShowRollbackDialog(false);
              }}
              className="h-11 lg:h-9"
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
            <AlertDialogCancel className="h-11 lg:h-9">{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onClearAll();
                setShowClearDialog(false);
              }}
              className={`h-11 lg:h-9 ${destructiveAction}`}
            >
              {t("editorShared.clearConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
