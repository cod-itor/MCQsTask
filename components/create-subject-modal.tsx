"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FolderPlus } from "lucide-react";
import { toast } from "sonner";
import { useSubjects } from "@/lib/subject-context";
import { NameDialog } from "@/components/sets/set-dialogs";
import { truncateName } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { OfflineError } from "@/lib/offline/require-online";

interface CreateSubjectModalProps {
  onClose: () => void;
  darkMode: boolean;
}

/** New subject: name it, then it opens right away. Mounted while shown. */
export default function CreateSubjectModal({ onClose }: CreateSubjectModalProps) {
  const t = useT();
  const { createSubject, setActiveSubject } = useSubjects();
  const router = useRouter();
  const pathname = usePathname();
  // Open while mounted; closing plays the exit animation, then unmounts.
  const [open, setOpen] = useState(true);

  return (
    <NameDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) window.setTimeout(onClose, 200);
      }}
      mode="create"
      title={t("createSubject.title")}
      description={t("createSubject.description")}
      icon={FolderPlus}
      label={t("createSubject.nameLabel")}
      placeholder={t("createSubject.namePlaceholder")}
      submitLabel={t("createSubject.submit")}
      pendingLabel={t("createSubject.creating")}
      validate={(name) =>
        !name ? t("createSubject.errorEmpty") : name.length < 2 ? t("createSubject.errorTooShort") : null
      }
      onSubmit={async (name) => {
        try {
          const id = await createSubject(name);
          // Open the new subject right away, as clicking it in the list would.
          setActiveSubject(id);
          if (!pathname.startsWith("/mcqs") && !pathname.startsWith("/library")) router.push("/mcqs");
          toast.success(t("createSubject.created", { name: truncateName(name) }));
          return null;
        } catch (err) {
          // Server details aren't shown to users; the dialog stays open to retry.
          return err instanceof OfflineError ? err.message : t("createSubject.errorFailed");
        }
      }}
    />
  );
}
