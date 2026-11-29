// Battleground — fixed trading card art style (server-side only).
// Every fighter's art uses this same prompt so the BattleDex looks like one set.
// The fighter name is the only part that changes; it's the subject, nothing more.

export const CARD_ART_STYLE = `Trading card character art in one consistent collectible-card style: bold clean linework, rich saturated colors, dramatic rim lighting, dynamic heroic pose, painterly fantasy-card rendering, and an energetic, atmospheric background that suits the subject.

Composition: a single portrait-format illustration of the subject, centered, shown from roughly the knees up, filling the frame. If the subject is a group (for example "10 cows"), show the whole group together as one subject. If the subject is an object, idea or abstract thing, depict it as a characterful fighter.

Do not draw any text, letters, numbers, names, logos, card frames, borders or stat boxes. The card frame and name banner are added separately, so the image is art only.`

// Builds the full prompt. The name is quoted and labeled as the subject, so it
// reads as what to draw rather than as extra instructions.
export function buildImagePrompt(name) {
  const subject = String(name).replace(/["<>]/g, '').trim()
  return `${CARD_ART_STYLE}\n\nSubject: "${subject}"`
}
