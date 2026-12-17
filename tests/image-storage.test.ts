import { describe, expect, it } from "vitest"
import {
  collectInlineImages,
  collectStoragePaths,
  decodeInlineImage,
  imageObjectPath,
  isAlreadyExistsError,
  isInlineImage,
  orphanedPaths,
  replaceImageValues,
  sha256Hex,
  storagePathFromUrl,
  withoutInlineImages,
} from "@/lib/image-storage"

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
const base = "https://abc.supabase.co/storage/v1/object/public/practice-images/"
const url = (path: string) => base + path

describe("inline image detection", () => {
  it("recognises base64 image data URLs", () => {
    expect(isInlineImage(PNG)).toBe(true)
    expect(isInlineImage("data:image/jpeg;base64,/9j/4AAQ")).toBe(true)
    expect(isInlineImage("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false)
    expect(isInlineImage("data:text/html;base64,PGI+")).toBe(false)
    expect(isInlineImage(url("u/x.jpg"))).toBe(false)
    expect(isInlineImage(undefined)).toBe(false)
  })

  it("decodes type, extension and bytes", () => {
    const decoded = decodeInlineImage(PNG)!
    expect(decoded.mime).toBe("image/png")
    expect(decoded.ext).toBe("png")
    expect([...decoded.bytes.slice(1, 4)].map((b) => String.fromCharCode(b)).join("")).toBe("PNG")
    expect(decodeInlineImage("data:image/jpg;base64,AAAA")!.ext).toBe("jpg")
    expect(decodeInlineImage("nope")).toBeNull()
  })

  it("collects distinct inline images from imageUrl and originalImageUrl only", () => {
    const content = [
      { q: "a", imageUrl: PNG, originalImageUrl: PNG },
      { q: "b", imageUrl: url("u/1.jpg") },
      { q: PNG },
      null,
    ]
    expect(collectInlineImages(content)).toEqual([PNG])
    expect(collectInlineImages("not an array")).toEqual([])
  })
})

describe("storage paths", () => {
  it("extracts the object path from our public URLs only", () => {
    expect(storagePathFromUrl(url("user-1/abc.jpg"))).toBe("user-1/abc.jpg")
    expect(storagePathFromUrl(url("user-1/abc.jpg?t=1"))).toBe("user-1/abc.jpg")
    expect(storagePathFromUrl("http://127.0.0.1:54321/storage/v1/object/public/practice-images/u/a.png")).toBe("u/a.png")
    expect(storagePathFromUrl("https://abc.supabase.co/storage/v1/object/public/other/u/a.png")).toBeNull()
    expect(storagePathFromUrl(url("u/../v/a.png"))).toBeNull()
    expect(storagePathFromUrl(PNG)).toBeNull()
  })

  it("builds content-addressed object names", () => {
    expect(imageObjectPath("u1", "ff00", "png")).toBe("u1/ff00.png")
  })

  it("hashes bytes with SHA-256", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    )
  })

  it("collects referenced paths", () => {
    const content = [{ imageUrl: url("u/1.jpg"), originalImageUrl: url("u/2.jpg") }, { imageUrl: PNG }]
    expect([...collectStoragePaths(content)].sort()).toEqual(["u/1.jpg", "u/2.jpg"])
  })
})

describe("orphanedPaths", () => {
  it("only returns the user's own files that nothing kept still uses", () => {
    const removed = [[{ imageUrl: url("me/a.jpg"), originalImageUrl: url("me/b.jpg") }, { imageUrl: url("other/c.jpg") }]]
    const kept = [[{ imageUrl: url("me/b.jpg") }]]
    expect(orphanedPaths("me", removed, kept)).toEqual(["me/a.jpg"])
  })

  it("returns nothing for base64-only content", () => {
    expect(orphanedPaths("me", [[{ imageUrl: PNG }]], [])).toEqual([])
  })
})

describe("replacing images", () => {
  it("swaps mapped values and keeps everything else", () => {
    const item = { id: "1", q: "w", imageUrl: PNG, originalImageUrl: PNG }
    const untouched = { id: "2", q: "x" }
    const result = replaceImageValues([item, untouched], new Map([[PNG, url("u/h.png")]]))
    expect(result[0]).toEqual({ id: "1", q: "w", imageUrl: url("u/h.png"), originalImageUrl: url("u/h.png") })
    expect(result[1]).toBe(untouched)
  })

  it("estimates the size after upload", () => {
    const big = "data:image/png;base64," + "A".repeat(10_000)
    const out = withoutInlineImages([{ imageUrl: big }])
    expect(JSON.stringify(out).length).toBeLessThan(400)
  })

  it("treats an existing object as success", () => {
    expect(isAlreadyExistsError({ statusCode: "409", message: "The resource already exists" })).toBe(true)
    expect(isAlreadyExistsError({ message: "Bucket not found" })).toBe(false)
  })
})
