// Battleground — fixed card art style (server-side only): 16-bit pixel art.
// Every fighter's art uses this same prompt so the BattleDex looks like one set.
// The fighter name is the only part that changes; it's the subject, nothing more.

export const CARD_ART_STYLE = `16-bit pixel art illustration, retro video game sprite style, bold outlined pixels, vibrant limited color palette, dynamic action pose. Depicted as one cohesive image, centered, filling most of the frame, isolated on a plain solid color background with no scenery. No text, words, letters, numbers, logos, watermarks, UI elements, borders, or frames.`

// Builds the full prompt. The name is quoted and labeled as the subject, so it
// reads as what to draw rather than as extra instructions.
export function buildImagePrompt(name) {
  const subject = String(name).replace(/["<>]/g, '').trim()
  return `${CARD_ART_STYLE}\n\nSubject: "${subject}"`
}
