"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSubjects } from "@/lib/subject-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { truncateName } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { OfflineError } from "@/lib/offline/require-online";

interface CreateSubjectModalProps {
  onClose: () => void;
  darkMode: boolean;
}

export default function CreateSubjectModal({
  onClose,
  darkMode,
}: CreateSubjectModalProps) {
  const t = useT();
  const { createSubject, setActiveSubject } = useSubjects();
  const router = useRouter();
  const pathname = usePathname();
  const [subjectName, setSubjectName] = useState("");
  const [error, setError] = useState("");

  const [isLoading, setIsLoading] = useState(false);

  const handleCreate = async () => {
    const name = subjectName.trim();
    if (!name) {
      setError(t("createSubject.errorEmpty"));
      return;
    }

    if (name.length < 2) {
      setError(t("createSubject.errorTooShort"));
      return;
    }

    setError("");
    setIsLoading(true);
    try {
      const id = await createSubject(name);
      // Open the new subject right away, as clicking it in the list would.
      setActiveSubject(id);
      if (!pathname.startsWith("/mcqs")) router.push("/mcqs");
      toast.success(t("createSubject.created", { name: truncateName(name) }));
      setSubjectName("");
      onClose();
    } catch (err) {
      // Server details aren't shown to users; keep the dialog open to retry.
      setError(err instanceof OfflineError ? err.message : t("createSubject.errorFailed"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isLoading && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("createSubject.title")}</DialogTitle>
          <DialogDescription>
            {t("createSubject.description")}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            handleCreate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="subject-name">{t("createSubject.nameLabel")}</Label>
            <Input
              id="subject-name"
              autoFocus
              value={subjectName}
              maxLength={200}
              placeholder={t("createSubject.namePlaceholder")}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "subject-name-error" : undefined}
              className="h-11"
              onChange={(e) => {
                setSubjectName(e.target.value);
                if (error) setError("");
              }}
            />
            {error ? (
              <p id="subject-name-error" role="alert" className="text-xs font-medium text-destructive dark:text-red-400">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose} disabled={isLoading}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" className="h-11 sm:h-9" pending={isLoading} pendingText={t("createSubject.creating")}>
              {t("createSubject.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
