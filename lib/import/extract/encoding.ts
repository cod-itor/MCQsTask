// Decodes text files the way they're really saved: UTF-8 (with or without BOM),
// UTF-16 LE/BE (Windows Notepad "Unicode"), and Windows-1252 when the bytes aren't
// valid UTF-8 (old Windows editors, Excel CSV exports).

export interface DecodedText {
  text: string
  encoding: "utf-8" | "utf-16le" | "utf-16be" | "windows-1252"
}

export function decodeText(data: ArrayBuffer | Uint8Array): DecodedText {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder("utf-8").decode(bytes.subarray(3)), encoding: "utf-8" }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), encoding: "utf-16le" }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), encoding: "utf-16be" }

  // UTF-16 without a BOM: many zero bytes in odd (LE) or even (BE) positions.
  const sample = bytes.subarray(0, Math.min(bytes.length, 4000))
  let zeroOdd = 0
  let zeroEven = 0
  for (let i = 0; i < sample.length; i++) {
    if (sample[i] !== 0) continue
    if (i % 2) zeroOdd++
    else zeroEven++
  }
  if (sample.length >= 8 && zeroOdd > sample.length * 0.3 && zeroEven < sample.length * 0.05) {
    return { text: new TextDecoder("utf-16le").decode(bytes), encoding: "utf-16le" }
  }
  if (sample.length >= 8 && zeroEven > sample.length * 0.3 && zeroOdd < sample.length * 0.05) {
    return { text: new TextDecoder("utf-16be").decode(bytes), encoding: "utf-16be" }
  }

  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "utf-8" }
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" }
  }
}
