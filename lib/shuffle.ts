/** Returns a shuffled copy of `items` (unbiased Fisher–Yates). The input is not changed. */
export function shuffleArray<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/**
 * Options that only make sense in their place: "All of the above", "None of these",
 * "Both A and B", "A and C", "Neither", "ទាំងអស់ខាងលើ"…
 */
const ANCHORED =
  /(?:\b(?:all|none|both|neither|either|any|each)\s+(?:of\s+)?(?:the\s+)?(?:above|below|these|those|preceding|following|previous|options?|answers?|choices?)\b|^\s*(?:both|neither|either|only)\s+\(?[a-h]\)?\s*(?:,|and|&|or|nor)\s*\(?[a-h]\)?|^\s*\(?[a-h]\)?\s*(?:,\s*\(?[a-h]\)?\s*)*(?:and|&|or)\s*\(?[a-h]\)?\s*(?:only|both|are correct|are true)?\s*\.?\s*$|ទាំងអស់ខាងលើ|ខាងលើទាំងអស់|គ្មានចម្លើយខាងលើ|មិនមានចម្លើយណាមួយខាងលើ)/iu

export function isAnchoredOption(text: string): boolean {
  return ANCHORED.test(text.replace(/<[^>]+>/g, ""))
}

/**
 * The order to show options in when they're mixed: a shuffled permutation of the
 * indexes, except that anchored options ("All of the above"…) keep their place.
 */
export function mixOptionOrder(options: readonly string[], random: () => number = Math.random): number[] {
  const free = options.map((_, i) => i).filter((i) => !isAnchoredOption(options[i]))
  const shuffled = shuffleArray(free, random)
  let k = 0
  return options.map((o, i) => (isAnchoredOption(o) ? i : shuffled[k++]))
}
