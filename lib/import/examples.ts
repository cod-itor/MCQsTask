// What a good AI answer looks like, per type ("Load example" in the paste step).
// Kept in English like the prompt; the parser reads Khmer just as well.

import type { ImportKind } from "./types"

export const EXAMPLE_ANSWERS: Record<ImportKind, string> = {
  mcq: `1. What is the capital of France?
A) Berlin
B) Paris
C) Rome
D) Madrid
Answer: B
Explanation: Paris has been the capital of France for centuries.

2. Which gas do plants take in from the air to make food?
A) Oxygen
B) Nitrogen
C) Carbon dioxide
D) Helium
Answer: C
Explanation: Plants use carbon dioxide, water and sunlight in photosynthesis.

3. What is 7 × 8?
A) 54
B) 56
C) 64
D) 48
Answer: B
Explanation: 7 × 8 = 56.
Tip: "5, 6, 7, 8": 56 = 7 × 8.`,

  reading: `Title: The Water Cycle
Passage:
Water moves between the sea, the air and the land. The sun heats the sea, and water turns into vapour through [blank]. High in the sky, the vapour cools and forms clouds.

When the drops in the clouds get heavy, they fall as rain.
Word bank: evaporation | condensation | freezing
Questions:
1. The sun heats the sea, and water turns into vapour through [blank].
Answer: evaporation

2. What makes the drops fall from the clouds?
A) The wind
B) They get heavy
C) The sun
D) The cold
Answer: B
Explanation: The passage says the drops fall when they get heavy.`,

  listening: `1. Word: benevolent
Answer: kind and wanting to help others
Tip: The benevolent teacher stayed late to help her students.

2. Word: reluctant
Answer: not willing to do something
Tip: He was reluctant to leave the party early.

3. Word: abundant
Answer: more than enough; plentiful
Tip: Fruit is abundant in the summer.`,
}
