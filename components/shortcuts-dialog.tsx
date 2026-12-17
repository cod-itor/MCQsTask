"use client";

import { Keyboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { useT } from "@/lib/i18n/client";

export interface Shortcut {
  keys: string;
  label: string;
}

/** "?" on a page: the single-key shortcuts it has. */
export function ShortcutsDialog({
  open,
  onOpenChange,
  shortcuts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shortcuts: Shortcut[];
}) {
  const t = useT();
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("home.shortcuts")}
      description={t("home.shortcutsBody")}
      icon={Keyboard}
      footer={
        <Button type="button" onClick={() => onOpenChange(false)}>
          {t("common.done")}
        </Button>
      }
    >
      <dl className="divide-y rounded-xl border">
        {shortcuts.map((s) => (
          <div key={s.keys} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
            <dt>{s.label}</dt>
            <dd>
              <Kbd className="h-6 min-w-6 border bg-background px-1.5 text-sm text-foreground shadow-xs">{s.keys}</Kbd>
            </dd>
          </div>
        ))}
      </dl>
    </ResponsiveDialog>
  );
}

/** The small "?" button that opens the shortcuts (desktop only: phones have no keyboard). */
export function ShortcutsButton({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onClick}
      aria-label={t("home.shortcuts")}
      title={`${t("home.shortcuts")} (?)`}
      className="hidden size-10 rounded-xl text-muted-foreground hover:text-foreground lg:inline-flex"
    >
      <Keyboard className="size-5" aria-hidden="true" />
    </Button>
  );
}
