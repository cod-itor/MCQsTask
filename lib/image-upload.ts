"use client"

import { createClient } from "@/lib/supabase/client"
import {
  IMAGE_BUCKET,
  collectInlineImages,
  decodeInlineImage,
  imageObjectPath,
  isAlreadyExistsError,
  replaceImageValues,
  sha256Hex,
} from "@/lib/image-storage"

/**
 * Uploads every base64 image in a listening set to Supabase Storage and returns
 * the content with public URLs instead.
 *
 * Never throws: if Storage is unavailable (no session, bucket not created yet,
 * network error) the remaining images simply stay inline as before, so saving
 * always works. `failed` tells the caller how many stayed inline.
 */
export async function hostInlineImages<T>(content: T[]): Promise<{ content: T[]; failed: number }> {
  const inline = collectInlineImages(content)
  if (inline.length === 0) return { content, failed: 0 }

  let userId: string | undefined
  const supabase = createClient()
  try {
    const { data } = await supabase.auth.getSession()
    userId = data.session?.user.id
  } catch {
    userId = undefined
  }
  if (!userId) return { content, failed: inline.length }

  const replacements = new Map<string, string>()
  let failed = 0
  let storageDown = false

  for (const dataUrl of inline) {
    if (storageDown) {
      failed++
      continue
    }
    try {
      const decoded = decodeInlineImage(dataUrl)
      if (!decoded) {
        failed++
        continue
      }
      const hash = await sha256Hex(decoded.bytes)
      const path = imageObjectPath(userId, hash, decoded.ext)
      const { error } = await supabase.storage
        .from(IMAGE_BUCKET)
        .upload(path, new Blob([decoded.bytes as BlobPart], { type: decoded.mime }), {
          contentType: decoded.mime,
          cacheControl: "31536000",
          upsert: false,
        })
      if (error && !isAlreadyExistsError(error)) throw error
      replacements.set(dataUrl, supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl)
    } catch (error) {
      console.warn("Image upload failed; keeping it inside the file instead.", error)
      failed++
      // One failure usually means all will fail (e.g. the bucket isn't set up): stop trying.
      storageDown = true
    }
  }

  return { content: replaceImageValues(content, replacements), failed }
}
