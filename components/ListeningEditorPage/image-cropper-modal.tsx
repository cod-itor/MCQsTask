"use client";

import React, { useState, useRef } from 'react';
import ReactCrop, { Crop, PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";

interface ImageCropperModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageSrc: string;
  onCropComplete: (croppedBase64: string) => void;
  darkMode: boolean;
}

async function getCroppedImg(
  image: HTMLImageElement,
  pixelCrop: PixelCrop
): Promise<string> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error('No 2d context');
  }

  const scaleX = image.naturalWidth / image.width;
  const scaleY = image.naturalHeight / image.height;

  // Set canvas size to the cropped area in natural pixels
  canvas.width = Math.floor(pixelCrop.width * scaleX);
  canvas.height = Math.floor(pixelCrop.height * scaleY);

  // Draw the image onto the canvas, cropping it
  ctx.drawImage(
    image,
    pixelCrop.x * scaleX,
    pixelCrop.y * scaleY,
    pixelCrop.width * scaleX,
    pixelCrop.height * scaleY,
    0,
    0,
    canvas.width,
    canvas.height
  );

  // Return base64 string
  return canvas.toDataURL('image/jpeg', 0.9);
}

const ASPECTS: { label: string; labelKey?: MessageKey; value: number | undefined }[] = [
  { label: "16:9", value: 16 / 9 },
  { label: "4:3", value: 4 / 3 },
  { label: "1:1", value: 1 },
  { label: "Free", labelKey: "cropper.free", value: undefined },
];

export function ImageCropperModal({ isOpen, onClose, imageSrc, onCropComplete }: ImageCropperModalProps) {
  const t = useT();
  const [aspect, setAspect] = useState<number | undefined>(16 / 9);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  const handleSave = async () => {
    if (!completedCrop || !imgRef.current) return;
    setIsProcessing(true);
    try {
      const croppedBase64 = await getCroppedImg(imgRef.current, completedCrop);
      onCropComplete(croppedBase64);
      onClose();
    } catch (e) {
      console.error(e);
      toast.error(t("cropper.failed"));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] flex-col overflow-y-auto overscroll-contain sm:max-w-4xl supports-[height:100dvh]:max-h-[90dvh]">
        <DialogHeader>
          <DialogTitle>{t("cropper.title")}</DialogTitle>
          <DialogDescription>{t("cropper.description")}</DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col items-center gap-4 rounded-lg bg-muted/60 p-3 sm:p-4">
          <div role="group" aria-label={t("cropper.aspectRatio")} className="flex flex-wrap justify-center gap-2">
            {ASPECTS.map((option) => {
              const selected = aspect === option.value;
              return (
                <Button
                  key={option.label}
                  variant={selected ? "default" : "outline"}
                  aria-pressed={selected}
                  onClick={() => setAspect(option.value)}
                  className={cn("h-11 min-w-16 md:h-8", selected && "gap-1")}
                >
                  {selected && <Check aria-hidden="true" />}
                  {option.labelKey ? t(option.labelKey) : option.label}
                </Button>
              );
            })}
          </div>
          <ReactCrop
            crop={crop}
            aspect={aspect}
            onChange={(_, percentCrop) => setCrop(percentCrop)}
            onComplete={(c) => setCompletedCrop(c)}
            className="max-h-full"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local data URL for the cropper */}
            <img
              ref={imgRef}
              src={imageSrc}
              // Stored images come from Supabase Storage: allow reading their pixels for cropping.
              crossOrigin={imageSrc.startsWith("data:") ? undefined : "anonymous"}
              alt={t("cropper.imageAlt")}
              className="max-h-[55vh] object-contain supports-[height:100dvh]:max-h-[55dvh]"
              onLoad={() => {
                // Default crop area covering most of the image
                setCrop({
                  unit: '%',
                  x: 10,
                  y: 10,
                  width: 80,
                  height: 80
                });
              }}
            />
          </ReactCrop>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={isProcessing} className="h-11 md:h-9">
            {t("common.cancel")}
          </Button>
          <Button
            onClick={handleSave}
            pending={isProcessing}
            pendingText={t("common.saving")}
            className="h-11 bg-violet-600 text-white hover:bg-violet-700 md:h-9"
          >
            {t("cropper.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
