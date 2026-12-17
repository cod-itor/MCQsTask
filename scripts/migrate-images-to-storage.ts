/**
 * One-off: move base64 images inside listening sets into Supabase Storage.
 *
 *   Dry run (default, changes nothing):
 *     npx -y tsx scripts/migrate-images-to-storage.ts
 *   Apply:
 *     npx -y tsx scripts/migrate-images-to-storage.ts --apply
 *
 * Env (pass inline; nothing is printed): DATABASE_URL (use the direct URL),
 * NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (only needed with --apply).
 *
 * Idempotent: only base64 `imageUrl` / `originalImageUrl` values are touched.
 * Objects are named by content hash (`<userId>/<sha256>.<ext>`), so a re-run, or
 * a run that stopped half way, re-uses what was already uploaded. A set edited
 * while the script runs is skipped (re-run the script to pick it up).
 * See docs/PRODUCTION_DB_RUNBOOK.md.
 */
import { PrismaClient } from "@prisma/client"
import { createClient } from "@supabase/supabase-js"
import {
  IMAGE_BUCKET,
  collectInlineImages,
  decodeInlineImage,
  imageObjectPath,
  isAlreadyExistsError,
  replaceImageValues,
  sha256Hex,
} from "../lib/image-storage"

const apply = process.argv.includes("--apply")

async function main() {
  const prisma = new PrismaClient()
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (apply && (!supabaseUrl || !serviceKey)) {
    throw new Error("--apply needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY")
  }
  const storage = apply ? createClient(supabaseUrl!, serviceKey!, { auth: { persistSession: false } }).storage : null

  console.log(apply ? "APPLY mode: images will be uploaded and sets updated." : "DRY RUN: nothing will be changed. Add --apply to migrate.")

  // Only ids first: listening sets with base64 images can be large.
  const sets = await prisma.practiceSet.findMany({
    where: { type: "listening" },
    select: { id: true, subject: { select: { userId: true } } },
    orderBy: { createdAt: "asc" },
  })

  let setsWithImages = 0
  let setsUpdated = 0
  let setsSkipped = 0
  let imagesFound = 0
  let bytesFound = 0
  let imagesUploaded = 0
  let failures = 0

  for (const { id, subject } of sets) {
    const set = await prisma.practiceSet.findUnique({ where: { id }, select: { content: true, updatedAt: true } })
    if (!set || !Array.isArray(set.content)) continue
    const inline = collectInlineImages(set.content)
    if (inline.length === 0) continue

    setsWithImages++
    imagesFound += inline.length
    for (const value of inline) bytesFound += decodeInlineImage(value)?.bytes.length ?? 0
    console.log(`- set ${id}: ${inline.length} inline image(s)`)
    if (!storage) continue

    const replacements = new Map<string, string>()
    try {
      for (const value of inline) {
        const decoded = decodeInlineImage(value)
        if (!decoded) continue
        const path = imageObjectPath(subject.userId, await sha256Hex(decoded.bytes), decoded.ext)
        const { error } = await storage.from(IMAGE_BUCKET).upload(path, decoded.bytes, {
          contentType: decoded.mime,
          cacheControl: "31536000",
          upsert: false,
        })
        if (error && !isAlreadyExistsError(error)) throw error
        if (!error) imagesUploaded++
        replacements.set(value, storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl)
      }
    } catch (error) {
      failures++
      console.error(`  upload failed for set ${id}; set left unchanged:`, error instanceof Error ? error.message : error)
      continue
    }

    const content = replaceImageValues(set.content as unknown[], replacements)
    // Only write if nobody saved the set meanwhile.
    const { count } = await prisma.practiceSet.updateMany({
      where: { id, updatedAt: set.updatedAt },
      data: { content: content as never },
    })
    if (count === 1) {
      setsUpdated++
    } else {
      setsSkipped++
      console.warn(`  set ${id} changed while migrating; skipped (re-run to retry)`)
    }
  }

  console.log("")
  console.log(`Listening sets scanned:      ${sets.length}`)
  console.log(`Sets with inline images:     ${setsWithImages}`)
  console.log(`Inline images found:         ${imagesFound} (${(bytesFound / 1024 / 1024).toFixed(1)} MB)`)
  if (apply) {
    console.log(`Images uploaded (new):       ${imagesUploaded}`)
    console.log(`Sets updated:                ${setsUpdated}`)
    console.log(`Sets skipped (edited):       ${setsSkipped}`)
    console.log(`Sets failed:                 ${failures}`)
  }
  await prisma.$disconnect()
  if (failures > 0) process.exitCode = 1
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
