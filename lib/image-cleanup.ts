import "server-only"

import prisma from "@/lib/prisma"
import { createClient } from "@/lib/supabase/server"
import { IMAGE_BUCKET, collectStoragePaths, orphanedPaths } from "@/lib/image-storage"

/**
 * Deletes the user's Storage images that the removed content used and no other
 * set of theirs still uses. Call it after the database change has committed.
 * Best effort: a failure is logged and never fails the user's action
 * (a leftover file is harmless; a failed delete of their set is not).
 */
export async function cleanupOrphanedImages(userId: string, removedContents: unknown[]) {
  try {
    const candidates = removedContents.some((content) =>
      [...collectStoragePaths(content)].some((path) => path.startsWith(`${userId}/`))
    )
    if (!candidates) return

    const kept = await prisma.practiceSet.findMany({
      where: { type: "listening", subject: { userId } },
      select: { content: true },
    })
    const paths = orphanedPaths(userId, removedContents, kept.map((set) => set.content))
    if (paths.length === 0) return

    const supabase = await createClient()
    // Storage removes at most 1000 objects per call.
    for (let i = 0; i < paths.length; i += 1000) {
      const { error } = await supabase.storage.from(IMAGE_BUCKET).remove(paths.slice(i, i + 1000))
      if (error) throw error
    }
  } catch (error) {
    console.error("Couldn't clean up unused images:", error)
  }
}
