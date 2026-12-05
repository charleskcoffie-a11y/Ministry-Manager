// Older readings sometimes contain a single block of prose.
export function devotionParagraphs(text: string): string[] {
  const paragraphs = text.trim().split(/\s*\n+\s*/).filter(Boolean);
  if (paragraphs.length !== 1) return paragraphs;
  const sentences = paragraphs[0].match(/[^.!?]+(?:[.!?]+[”’"']*(?=\s|$)|$)/gu)?.map(s => s.trim()).filter(Boolean);
  if (!sentences || sentences.length < 2) return paragraphs;
  const middle = Math.ceil(sentences.length / 2);
  return [sentences.slice(0, middle).join(' '), sentences.slice(middle).join(' ')];
}
