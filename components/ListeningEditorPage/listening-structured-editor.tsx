"use client";

import { useRef, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Trash2, ImagePlus, X, Crop } from "lucide-react";
import type { ListeningQuestion } from "@/lib/types";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import dynamic from "next/dynamic";

// The cropper (and react-image-crop) is only needed after an image is picked.
const ImageCropperModal = dynamic(
  () => import("./image-cropper-modal").then((mod) => mod.ImageCropperModal),
  { ssr: false }
);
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

interface ListeningStructuredEditorProps {
  questions: ListeningQuestion[];
  onChange: (questions: ListeningQuestion[]) => void;
  displayedQuestions?: ListeningQuestion[];
  darkMode: boolean;
}

/** The three optional study tips, each with its own tint (the field also has its own label). */
const TIP_FIELDS = [
  {
    field: "easy",
    label: "listeningEditor.tipEasy" as MessageKey,
    placeholder: "listeningEditor.tipEasyPlaceholder" as MessageKey,
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-950 placeholder:text-emerald-800/70 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100 dark:placeholder:text-emerald-300/70",
  },
  {
    field: "keywords",
    label: "listeningEditor.tipKeywords" as MessageKey,
    placeholder: "listeningEditor.tipKeywordsPlaceholder" as MessageKey,
    className:
      "border-amber-200 bg-amber-50 text-amber-950 placeholder:text-amber-800/70 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100 dark:placeholder:text-amber-300/70",
  },
  {
    field: "memory",
    label: "listeningEditor.tipMemory" as MessageKey,
    placeholder: "listeningEditor.tipMemoryPlaceholder" as MessageKey,
    className:
      "border-blue-200 bg-blue-50 text-blue-950 placeholder:text-blue-800/70 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100 dark:placeholder:text-blue-300/70",
  },
] as const;

const alertDestructive =
  "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40";

export function ListeningStructuredEditor({
  questions,
  onChange,
  displayedQuestions,
  darkMode,
}: ListeningStructuredEditorProps) {
  const t = useT();
  // States for confirmations
  const [confirmReplaceId, setConfirmReplaceId] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const [confirmDeleteImageId, setConfirmDeleteImageId] = useState<string | null>(null);

  // States for cropper
  const [croppingImageId, setCroppingImageId] = useState<string | null>(null);
  const [croppingImageSrc, setCroppingImageSrc] = useState<string | null>(null);

  // File reading finishes asynchronously: always apply changes to the latest list.
  const questionsRef = useRef(questions);
  questionsRef.current = questions;

  // A new upload that is waiting in the cropper, with the original it replaced,
  // so cancelling the crop can undo it instead of leaving a hidden image behind.
  const pendingUploadRef = useRef<{ id: string; previousOriginal?: string } | null>(null);

  // One hidden image input per word, opened by its "Add image" button.
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});
  const openImagePicker = (id: string) => fileInputsRef.current[id]?.click();

  const handleUpdateWord = (id: string, newWord: string) => {
    onChange(questions.map((q) => (q.id === id ? { ...q, q: newWord } : q)));
  };

  const handleUpdateAnswer = (id: string, newAnswer: string) => {
    onChange(questions.map((q) => (q.id === id ? { ...q, a: newAnswer } : q)));
  };

  const handleUpdateField = (id: string, field: keyof ListeningQuestion, value: string) => {
    onChange(questions.map((q) => (q.id === id ? { ...q, [field]: value } : q)));
  };

  const openCropperForUpload = (id: string, base64: string) => {
    const current = questionsRef.current.find((q) => q.id === id);
    pendingUploadRef.current = { id, previousOriginal: current?.originalImageUrl };
    onChange(questionsRef.current.map((q) => (q.id === id ? { ...q, originalImageUrl: base64 } : q)));
    setCroppingImageSrc(base64);
    setCroppingImageId(id);
  };

  const processFile = (id: string, file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      // If the file is > 5MB, auto trigger cropper
      if (file.size > 5 * 1024 * 1024) {
        openCropperForUpload(id, base64);
      } else {
        // Check dimensions
        const img = new Image();
        img.onload = () => {
          if (img.width > 1200) {
            // Automatically prompt to crop if very wide
            openCropperForUpload(id, base64);
          } else {
            // Otherwise just save it
            onChange(questionsRef.current.map((q) => (q.id === id ? { ...q, imageUrl: base64, originalImageUrl: base64 } : q)));
          }
        };
        img.src = base64;
      }
    };
    reader.readAsDataURL(file);
  };

  const closeCropper = () => {
    const pending = pendingUploadRef.current;
    pendingUploadRef.current = null;
    // Cancelled an upload's crop: restore the previous original (or remove the new one).
    if (pending) {
      onChange(
        questionsRef.current.map((q) => {
          if (q.id !== pending.id) return q;
          if (pending.previousOriginal) return { ...q, originalImageUrl: pending.previousOriginal };
          const { originalImageUrl, ...rest } = q;
          return rest;
        })
      );
    }
    setCroppingImageId(null);
    setCroppingImageSrc(null);
  };

  const handleFileInput = (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const q = questions.find((item) => item.id === id);
    if (q?.imageUrl) {
      setPendingFile(file);
      setConfirmReplaceId(id);
    } else {
      processFile(id, file);
    }
    e.target.value = ''; // Reset input
  };

  const confirmReplace = () => {
    if (confirmReplaceId && pendingFile) {
      processFile(confirmReplaceId, pendingFile);
    }
    setConfirmReplaceId(null);
    setPendingFile(null);
  };

  const cancelReplace = () => {
    setConfirmReplaceId(null);
    setPendingFile(null);
  };

  const confirmDeleteImage = () => {
    if (confirmDeleteImageId) {
      onChange(questions.map((q) => {
        if (q.id === confirmDeleteImageId) {
          const { imageUrl, originalImageUrl, ...rest } = q;
          return rest;
        }
        return q;
      }));
    }
    setConfirmDeleteImageId(null);
  };

  const handleCropComplete = (croppedBase64: string) => {
    // The crop was saved: keep the new upload.
    pendingUploadRef.current = null;
    if (croppingImageId) {
      onChange(questionsRef.current.map((q) => (q.id === croppingImageId ? { ...q, imageUrl: croppedBase64 } : q)));
    }
  };

  const handleDeleteWord = (id: string) => {
    onChange(questions.filter((q) => q.id !== id));
  };

  const handleAutoResize = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    e.target.style.height = "auto";
    e.target.style.height = `${e.target.scrollHeight}px`;
  };

  const renderList = displayedQuestions || questions;

  return (
    <div className="space-y-3">
      {renderList.length === 0 && (
        <div className="flex flex-col items-center rounded-xl border border-dashed bg-card px-6 py-10 text-center">
          <p className="font-medium">
            {questions.length > 0 ? t("listeningEditor.listNoMatchesTitle") : t("listeningEditor.emptyTitle")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {questions.length > 0
              ? t("listeningEditor.listNoMatchesBody")
              : t("listeningEditor.listEmptyBody")}
          </p>
        </div>
      )}

      {renderList.length > 0 && (
        <ol className="space-y-3">
          {renderList.map((q, i) => {
            const actualIndex = questions.findIndex(orig => orig.id === q.id);
            const displayNum = actualIndex >= 0 ? actualIndex + 1 : i + 1;
            const imageLabel = q.imageUrl ? t("listeningEditor.replaceImageForWord", { number: displayNum }) : t("listeningEditor.addImageToWord", { number: displayNum });

            return (
              <li
                key={q.id ? `${q.id}-${i}` : `fallback-${i}`}
                className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-xl border bg-card p-3 shadow-xs sm:p-4 md:grid-cols-[auto_minmax(0,1fr)_auto]"
              >
                <span
                  aria-hidden="true"
                  className="col-start-1 row-start-1 flex size-8 items-center justify-center rounded-lg bg-violet-500/10 text-xs font-semibold text-violet-700 tabular-nums dark:text-violet-300"
                >
                  {displayNum}
                </span>

                {/* Fields: full width under the number on phones, in the middle column from md */}
                <div className="col-span-2 row-start-2 flex min-w-0 flex-col gap-2 md:col-span-1 md:col-start-2 md:row-start-1">
                  <Textarea
                    value={q.q}
                    onChange={(e) => handleUpdateWord(q.id, e.target.value)}
                    onInput={handleAutoResize}
                    placeholder={t("listeningEditor.wordPlaceholder")}
                    aria-label={t("listeningEditor.wordNumber", { number: displayNum })}
                    rows={1}
                    className="min-h-11 w-full resize-y overflow-hidden text-base font-medium break-words md:text-sm"
                  />
                  <Textarea
                    value={q.a || ""}
                    onChange={(e) => handleUpdateAnswer(q.id, e.target.value)}
                    onInput={handleAutoResize}
                    placeholder={t("listeningEditor.answerPlaceholder")}
                    aria-label={t("listeningEditor.answerLabel", { number: displayNum })}
                    rows={1}
                    className="min-h-11 w-full resize-y overflow-hidden text-base break-words md:text-sm"
                  />
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                    {TIP_FIELDS.map((tip) => (
                      <Textarea
                        key={tip.field}
                        value={q[tip.field] || ""}
                        onChange={(e) => handleUpdateField(q.id, tip.field, e.target.value)}
                        onInput={handleAutoResize}
                        placeholder={t(tip.placeholder)}
                        aria-label={t("listeningEditor.tipLabel", { tip: t(tip.label), number: displayNum })}
                        rows={1}
                        className={`min-h-11 w-full resize-y overflow-hidden text-sm break-words md:min-h-[38px] ${tip.className}`}
                      />
                    ))}
                  </div>
                  {q.imageUrl && (
                    <div className="relative mt-1 flex w-full justify-center rounded-lg border bg-muted/40 p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element -- user-supplied data URL */}
                      <img
                        src={q.imageUrl}
                        alt={t("listeningEditor.imageAlt", { number: displayNum })}
                        loading="lazy"
                        decoding="async"
                        className="max-h-[400px] max-w-full rounded-md object-contain"
                      />
                      <div className="absolute top-3 right-3 flex flex-col gap-2">
                        <Button
                          variant="secondary"
                          size="icon"
                          onClick={() => setConfirmDeleteImageId(q.id)}
                          className="size-11 rounded-full bg-background/95 text-destructive shadow-md hover:bg-background md:size-9 dark:text-red-400"
                          aria-label={t("listeningEditor.removeImageFromWord", { number: displayNum })}
                          title={t("listeningEditor.removeImage")}
                        >
                          <X aria-hidden="true" />
                        </Button>
                        <Button
                          variant="secondary"
                          size="icon"
                          onClick={() => {
                            setCroppingImageSrc(q.originalImageUrl || q.imageUrl!);
                            setCroppingImageId(q.id);
                          }}
                          className="size-11 rounded-full bg-background/95 text-violet-700 shadow-md hover:bg-background md:size-9 dark:text-violet-300"
                          aria-label={t("listeningEditor.cropImageForWord", { number: displayNum })}
                          title={t("listeningEditor.adjustOrCrop")}
                        >
                          <Crop aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Actions: top right on phones, a column on the right from md */}
                <div className="col-start-2 row-start-1 flex justify-end gap-1 md:col-start-3 md:flex-col">
                  <input
                    ref={(el) => {
                      fileInputsRef.current[q.id] = el;
                    }}
                    type="file"
                    className="hidden"
                    accept="image/*"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={(e) => handleFileInput(q.id, e)}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openImagePicker(q.id)}
                    className="size-11 text-violet-700 hover:bg-violet-500/10 hover:text-violet-800 md:size-9 dark:text-violet-300 dark:hover:text-violet-200"
                    aria-label={imageLabel}
                    title={q.imageUrl ? t("listeningEditor.replaceImage") : t("listeningEditor.addImage")}
                  >
                    <ImagePlus aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDeleteWord(q.id)}
                    className="size-11 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
                    aria-label={t("listeningEditor.deleteWordNumber", { number: displayNum })}
                    title={t("listeningEditor.deleteWord")}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {/* Confirmation dialogs */}
      <AlertDialog open={!!confirmReplaceId} onOpenChange={(open) => !open && cancelReplace()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("listeningEditor.replaceImageTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("listeningEditor.replaceImageBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmReplace} className="h-11 md:h-9">
              {t("listeningEditor.replaceImage")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmDeleteImageId} onOpenChange={(open) => !open && setConfirmDeleteImageId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("listeningEditor.removeImageTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("listeningEditor.removeImageBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteImage} className={`h-11 md:h-9 ${alertDestructive}`}>
              {t("listeningEditor.removeImage")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cropper */}
      {croppingImageSrc && (
        <ImageCropperModal
          isOpen={!!croppingImageId}
          onClose={closeCropper}
          imageSrc={croppingImageSrc}
          onCropComplete={handleCropComplete}
          darkMode={darkMode}
        />
      )}
    </div>
  );
}
