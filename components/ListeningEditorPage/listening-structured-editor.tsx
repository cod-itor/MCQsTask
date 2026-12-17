"use client";

import type React from "react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Crop, ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TipFields } from "@/components/editor/fields";
import { EditorSplit, moveItem, removeWithUndo, type MobileView } from "@/components/editor/editor-split";
import { SearchListening } from "./search-listening";
import type { ListeningQuestion } from "@/lib/types";
import { useT } from "@/lib/i18n/client";

// The cropper (and react-image-crop) is only needed after an image is picked.
const ImageCropperModal = dynamic(
  () => import("./image-cropper-modal").then((mod) => mod.ImageCropperModal),
  { ssr: false }
);

/** A new, empty word. */
export const blankWord = (): ListeningQuestion => ({ id: crypto.randomUUID(), q: "" });

type SetQuestions = React.Dispatch<React.SetStateAction<ListeningQuestion[]>>;

interface ListeningStructuredEditorProps {
  questions: ListeningQuestion[];
  onChange: SetQuestions;
  darkMode: boolean;
  selectedId: string | null;
  onSelect: (id: string, options?: { open?: boolean }) => void;
  mobileView: MobileView;
  onMobileViewChange: (view: MobileView) => void;
  focusId: string | null;
  onAdd: () => void;
}

/** Word list (with search) and the selected word's form, edited in place. */
export function ListeningStructuredEditor({
  questions,
  onChange,
  darkMode,
  selectedId,
  onSelect,
  mobileView,
  onMobileViewChange,
  focusId,
  onAdd,
}: ListeningStructuredEditorProps) {
  const t = useT();
  const [filtered, setFiltered] = useState<ListeningQuestion[]>(questions);

  // Cropper
  const [croppingImageId, setCroppingImageId] = useState<string | null>(null);
  const [croppingImageSrc, setCroppingImageSrc] = useState<string | null>(null);
  // A new upload waiting in the cropper, with the original it replaced, so
  // cancelling the crop can undo it instead of leaving a hidden image behind.
  const pendingUploadRef = useRef<{ id: string; previousOriginal?: string } | null>(null);

  // File reading finishes asynchronously: always apply changes to the latest list.
  const questionsRef = useRef(questions);
  useLayoutEffect(() => {
    questionsRef.current = questions;
  });

  const updateOne = useCallback(
    (id: string, patch: Partial<ListeningQuestion>) =>
      onChange((prev) =>
        prev.map((q) => {
          if (q.id !== id) return q;
          const next = { ...q, ...patch };
          for (const key of ["a", "easy", "keywords", "memory"] as const) {
            if (key in patch && !next[key]) delete next[key];
          }
          return next;
        })
      ),
    [onChange]
  );

  const openCropperForUpload = (id: string, base64: string) => {
    const current = questionsRef.current.find((q) => q.id === id);
    pendingUploadRef.current = { id, previousOriginal: current?.originalImageUrl };
    onChange((prev) => prev.map((q) => (q.id === id ? { ...q, originalImageUrl: base64 } : q)));
    setCroppingImageSrc(base64);
    setCroppingImageId(id);
  };

  /** Reads a picked or dropped image. Replacing an image can be undone from the toast. */
  const processFile = (id: string, file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error(t("editorUi.onlyImages"));
      return;
    }
    const before = questionsRef.current.find((q) => q.id === id);
    const previous = before?.imageUrl ? { imageUrl: before.imageUrl, originalImageUrl: before.originalImageUrl } : null;
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      const done = () => {
        if (previous) {
          toast.success(t("editorUi.imageReplaced"), {
            action: {
              label: t("listeningEditor.undo"),
              onClick: () => onChange((prev) => prev.map((q) => (q.id === id ? { ...q, ...previous } : q))),
            },
          });
        }
      };
      // Large or very wide images open the cropper first.
      if (file.size > 5 * 1024 * 1024) {
        openCropperForUpload(id, base64);
        return;
      }
      const img = new Image();
      img.onload = () => {
        if (img.width > 1200) {
          openCropperForUpload(id, base64);
        } else {
          onChange((prev) => prev.map((q) => (q.id === id ? { ...q, imageUrl: base64, originalImageUrl: base64 } : q)));
          done();
        }
      };
      img.src = base64;
    };
    reader.readAsDataURL(file);
  };

  const closeCropper = () => {
    const pending = pendingUploadRef.current;
    pendingUploadRef.current = null;
    // Cancelled an upload's crop: restore the previous original (or remove the new one).
    if (pending) {
      onChange((prev) =>
        prev.map((q) => {
          if (q.id !== pending.id) return q;
          if (pending.previousOriginal) return { ...q, originalImageUrl: pending.previousOriginal };
          const rest = { ...q };
          delete rest.originalImageUrl;
          return rest;
        })
      );
    }
    setCroppingImageId(null);
    setCroppingImageSrc(null);
  };

  const handleCropComplete = (croppedBase64: string) => {
    // The crop was saved: keep the new upload.
    pendingUploadRef.current = null;
    if (croppingImageId) {
      const id = croppingImageId;
      onChange((prev) => prev.map((q) => (q.id === id ? { ...q, imageUrl: croppedBase64 } : q)));
    }
  };

  const removeImage = (id: string) => {
    const before = questionsRef.current.find((q) => q.id === id);
    if (!before?.imageUrl) return;
    const previous = { imageUrl: before.imageUrl, originalImageUrl: before.originalImageUrl };
    onChange((prev) =>
      prev.map((q) => {
        if (q.id !== id) return q;
        const rest = { ...q };
        delete rest.imageUrl;
        delete rest.originalImageUrl;
        return rest;
      })
    );
    toast.success(t("editorUi.imageRemoved"), {
      action: {
        label: t("listeningEditor.undo"),
        onClick: () => onChange((prev) => prev.map((q) => (q.id === id ? { ...q, ...previous } : q))),
      },
    });
  };

  return (
    <>
      <EditorSplit
        accent="violet"
        items={questions}
        displayed={filtered}
        selectedId={selectedId}
        onSelect={onSelect}
        mobileView={mobileView}
        onMobileViewChange={onMobileViewChange}
        search={<SearchListening questions={questions} onFilterChange={setFiltered} darkMode={darkMode} />}
        listLabel={t("editorUi.wordsList")}
        itemName={(n) => t("editorUi.wordN", { number: n })}
        renderRow={(q) => (
          <span className="flex items-start gap-2">
            <span className="min-w-0 flex-1">
              <span className="line-clamp-1 text-sm font-medium break-words text-foreground">
                {q.q.trim() || <span className="text-muted-foreground italic">{t("editorUi.untitledWord")}</span>}
              </span>
              {q.a?.trim() && (
                <span className="mt-0.5 line-clamp-1 text-xs break-words text-muted-foreground">{q.a}</span>
              )}
            </span>
            {q.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- user-supplied data URL
              <img src={q.imageUrl} alt="" loading="lazy" decoding="async" className="size-9 shrink-0 rounded object-cover" />
            )}
          </span>
        )}
        renderDetail={(q, number) => (
          <WordForm
            key={q.id}
            value={q}
            number={number}
            autoFocus={focusId === q.id}
            onUpdate={(patch) => updateOne(q.id, patch)}
            onPickImage={(file) => processFile(q.id, file)}
            onCrop={() => {
              setCroppingImageSrc(q.originalImageUrl || q.imageUrl!);
              setCroppingImageId(q.id);
            }}
            onRemoveImage={() => removeImage(q.id)}
          />
        )}
        addLabel={t("listeningEditor.addWord")}
        onAdd={onAdd}
        onRemove={(id, number) =>
          removeWithUndo(onChange, questions, id, t("editorUi.removedWord", { number }), t("listeningEditor.undo"))
        }
        onMove={(id, direction) => moveItem(onChange, id, direction)}
        noMatchTitle={t("listeningEditor.listNoMatchesTitle")}
        noMatchBody={t("listeningEditor.listNoMatchesBody")}
      />

      {croppingImageSrc && (
        <ImageCropperModal
          isOpen={!!croppingImageId}
          onClose={closeCropper}
          imageSrc={croppingImageSrc}
          onCropComplete={handleCropComplete}
          darkMode={darkMode}
        />
      )}
    </>
  );
}

function WordForm({
  value,
  number,
  autoFocus,
  onUpdate,
  onPickImage,
  onCrop,
  onRemoveImage,
}: {
  value: ListeningQuestion;
  number: number;
  autoFocus: boolean;
  onUpdate: (patch: Partial<ListeningQuestion>) => void;
  onPickImage: (file: File) => void;
  onCrop: () => void;
  onRemoveImage: () => void;
}) {
  const t = useT();
  const id = useId();
  const wordRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (autoFocus) wordRef.current?.focus();
  }, [autoFocus]);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor={`${id}-word`} className="font-semibold">
          {t("editorUi.wordField")}
        </Label>
        <Textarea
          ref={wordRef}
          id={`${id}-word`}
          value={value.q}
          onChange={(e) => onUpdate({ q: e.target.value })}
          placeholder={t("listeningEditor.wordPlaceholder")}
          rows={2}
          className="min-h-14 resize-y text-base font-medium break-words md:text-sm"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${id}-answer`} className="font-semibold">
          {t("editorUi.answerField")}{" "}
          <span className="font-normal text-muted-foreground">{t("editorUi.optional")}</span>
        </Label>
        <Textarea
          id={`${id}-answer`}
          value={value.a ?? ""}
          onChange={(e) => onUpdate({ a: e.target.value })}
          placeholder={t("listeningEditor.answerPlaceholder")}
          rows={3}
          className="min-h-20 resize-y text-base break-words md:text-sm"
        />
      </div>

      {/* Image */}
      <div className="space-y-2">
        <p className="text-sm font-semibold">
          {t("editorUi.imageField")}{" "}
          <span className="font-normal text-muted-foreground">{t("editorUi.optional")}</span>
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onPickImage(file);
          }}
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) onPickImage(file);
          }}
          className={
            dragging
              ? "rounded-xl border-2 border-dashed border-violet-500 bg-violet-500/5 p-2"
              : value.imageUrl
                ? "rounded-xl border bg-muted/30 p-2"
                : "rounded-xl border-2 border-dashed bg-muted/20 p-2"
          }
        >
          {value.imageUrl ? (
            <div className="space-y-2">
              <div className="flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- user-supplied data URL */}
                <img
                  src={value.imageUrl}
                  alt={t("listeningEditor.imageAlt", { number })}
                  loading="lazy"
                  decoding="async"
                  className="max-h-80 max-w-full rounded-md object-contain"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => fileRef.current?.click()} className="h-11 flex-1 md:h-9">
                  <ImagePlus aria-hidden="true" />
                  {t("listeningEditor.replaceImage")}
                </Button>
                <Button variant="outline" onClick={onCrop} className="h-11 flex-1 md:h-9">
                  <Crop aria-hidden="true" />
                  {t("listeningEditor.adjustOrCrop")}
                </Button>
                <Button
                  variant="outline"
                  onClick={onRemoveImage}
                  className="h-11 flex-1 text-destructive hover:bg-destructive/10 hover:text-destructive md:h-9 dark:text-red-400"
                >
                  <Trash2 aria-hidden="true" />
                  {t("listeningEditor.removeImage")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
              <p className="text-sm text-muted-foreground">{t("editorUi.dropImage")}</p>
              <Button variant="outline" onClick={() => fileRef.current?.click()} className="h-11 md:h-9">
                <ImagePlus aria-hidden="true" />
                {t("listeningEditor.addImage")}
              </Button>
            </div>
          )}
        </div>
      </div>

      <TipFields value={value} onChange={(field, text) => onUpdate({ [field]: text })} />
    </div>
  );
}
