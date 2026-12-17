"use client";

import type React from "react";
import { useLayoutEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

export type DialogTone = "default" | "destructive" | "mcq" | "reading" | "listening";

/** Icon tile colours: the type colours from the design system, red for destructive. */
const TONE: Record<DialogTone, string> = {
  default: "bg-primary/10 text-primary dark:text-blue-300",
  destructive: "bg-destructive/10 text-destructive dark:text-red-400",
  mcq: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  reading: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  listening: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
};

interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Shown in a tile next to the title. */
  icon?: React.ElementType;
  tone?: DialogTone;
  /** While true, Escape, the backdrop, a swipe and the close button don't close it. */
  pending?: boolean;
  /** The body (fields, text). */
  children?: React.ReactNode;
  /** Buttons, Cancel first then the primary action. */
  footer?: React.ReactNode;
  /** When set, body and footer are one form: Enter submits. */
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
  /** Extra classes for the desktop dialog (e.g. a wider max width). */
  className?: string;
  /** What gets focus when it opens (default: the first focusable element). */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
}

/**
 * The element to give focus back to when a dialog closes. When the dialog was opened
 * from a dropdown menu item (which is gone by then), that's the menu's trigger button.
 */
function focusReturnTarget(el: Element | null): HTMLElement | null {
  if (!(el instanceof HTMLElement) || el === document.body) return null;
  const menu = el.closest('[role="menu"]');
  if (menu) {
    const triggerId = menu.getAttribute("aria-labelledby");
    const trigger = triggerId ? document.getElementById(triggerId) : null;
    return trigger instanceof HTMLElement ? trigger : null;
  }
  return el;
}

/**
 * One dialog look for the whole app: a centred dialog on desktop and a bottom sheet
 * on phones. Title with an optional icon, a short description, the body, and a footer
 * with Cancel then the primary action. Focus moves into it when it opens and back to
 * whatever opened it when it closes.
 */
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  icon: Icon,
  tone = "default",
  pending = false,
  children,
  footer,
  onSubmit,
  className,
  initialFocusRef,
}: ResponsiveDialogProps) {
  const isMobile = useIsMobile();
  const returnRef = useRef<HTMLElement | null>(null);

  // Remember what opened the dialog (before focus moves into it).
  useLayoutEffect(() => {
    if (open) returnRef.current = focusReturnTarget(document.activeElement);
  }, [open]);

  const handleOpenChange = (next: boolean) => {
    if (!next && pending) return;
    onOpenChange(next);
  };

  const returnFocus = (e: Event) => {
    const el = returnRef.current;
    if (el && el.isConnected) {
      e.preventDefault();
      el.focus({ preventScroll: true });
    }
  };

  const focusFirst = (e: Event) => {
    const el = initialFocusRef?.current;
    if (el) {
      e.preventDefault();
      el.focus({ preventScroll: true });
    }
  };

  const heading = (TitleTag: typeof DialogTitle | typeof DrawerTitle) => (
    <div className="flex items-start gap-3 text-left">
      {Icon ? (
        <span aria-hidden="true" className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", TONE[tone])}>
          <Icon className="size-5" />
        </span>
      ) : null}
      <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
        <TitleTag className="text-lg leading-snug font-semibold [overflow-wrap:anywhere]">{title}</TitleTag>
        {description ? (
          isMobile ? (
            <DrawerDescription className="text-sm text-pretty text-muted-foreground [overflow-wrap:anywhere]">
              {description}
            </DrawerDescription>
          ) : (
            <DialogDescription className="text-pretty [overflow-wrap:anywhere]">{description}</DialogDescription>
          )
        ) : null}
      </div>
    </div>
  );

  const inner = (Footer: typeof DialogFooter | typeof DrawerFooter) => {
    const body = (
      <>
        {children ? <div className="space-y-4">{children}</div> : null}
        {footer ? (
          <Footer
            className={cn(
              // Phones: full-width buttons, primary on top. Desktop: right-aligned, Cancel first.
              "flex-col-reverse gap-2 p-0 sm:flex-row sm:justify-end [&_button]:h-11 sm:[&_button]:h-9 [&_button]:w-full sm:[&_button]:w-auto",
              children ? "mt-6" : "mt-2"
            )}
          >
            {footer}
          </Footer>
        ) : null}
      </>
    );
    return onSubmit ? (
      <form noValidate onSubmit={onSubmit} aria-busy={pending || undefined}>
        {body}
      </form>
    ) : (
      <div aria-busy={pending || undefined}>{body}</div>
    );
  };

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={handleOpenChange} dismissible={!pending} autoFocus repositionInputs={false}>
        <DrawerContent
          onOpenAutoFocus={focusFirst}
          onCloseAutoFocus={returnFocus}
          className="max-h-[92dvh] rounded-t-2xl"
        >
          <div className="overflow-y-auto overscroll-contain px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <DrawerHeader className="p-0 pb-5 text-left">{heading(DrawerTitle)}</DrawerHeader>
            {inner(DrawerFooter)}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        onOpenAutoFocus={focusFirst}
        onCloseAutoFocus={returnFocus}
        showCloseButton={!pending}
        className={cn("gap-0 rounded-2xl p-6 sm:max-w-md", className)}
      >
        <DialogHeader className="pr-6 pb-5">{heading(DialogTitle)}</DialogHeader>
        {inner(DialogFooter)}
      </DialogContent>
    </Dialog>
  );
}

/** A labelled field with its validation message under it, for use inside a ResponsiveDialog. */
export function DialogField({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: React.ReactNode;
  error?: string | null;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** A message for errors that aren't about one field (e.g. the server failed). */
export function DialogError({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive dark:text-red-400">
      {children}
    </p>
  );
}
