export type DevotionLength = 'short' | 'standard' | 'long';
export type DevotionAudience = 'everyone' | 'youth' | 'family' | 'bereaved';
export type DevotionLanguage = 'en' | 'tw' | 'fat';

export interface DevotionStyle {
  length: DevotionLength;
  audience: DevotionAudience;
  language: DevotionLanguage;
}

export const lengthNames: Record<DevotionLength, string> = {
  short: 'Short', standard: 'Standard', long: 'Long',
};
export const audienceNames: Record<DevotionAudience, string> = {
  everyone: 'Everyone', youth: 'Youth', family: 'Families', bereaved: 'Bereaved',
};
export const languageNames: Record<DevotionLanguage, string> = {
  en: 'English', tw: 'Twi', fat: 'Fante',
};

// Headings printed on the page, the PDF and the share card.
export const devotionLabels: Record<DevotionLanguage, { reflection: string; prayer: string }> = {
  en: { reflection: 'Reflection', prayer: 'Prayer' },
  tw: { reflection: 'Nsusuwii', prayer: 'Mpaebɔ' },
  fat: { reflection: 'Ndwendwen', prayer: 'Mpaebɔ' },
};

export const defaultStyle: DevotionStyle = { length: 'standard', audience: 'everyone', language: 'en' };
const STORAGE_KEY = 'devotion-style';

export function loadDevotionStyle(): DevotionStyle {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      length: saved.length in lengthNames ? saved.length : defaultStyle.length,
      audience: saved.audience in audienceNames ? saved.audience : defaultStyle.audience,
      language: saved.language in languageNames ? saved.language : defaultStyle.language,
    };
  } catch {
    return defaultStyle;
  }
}

export function saveDevotionStyle(style: DevotionStyle) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(style));
  } catch {
    // The choice still applies until the page is closed.
  }
}

export const describeStyle = ({ length, audience, language }: DevotionStyle) =>
  [lengthNames[length], audienceNames[audience], languageNames[language]].join(' · ');

const lengthPrompts: Record<DevotionLength, string> = {
  short: 'Write 50–70 words in one devotional paragraph, with one concrete application.',
  standard: 'Write 100–140 words in two devotional paragraphs separated by a blank line, with one concrete application.',
  long: 'Write 280–340 words in four devotional paragraphs separated by blank lines: the passage in its setting, what it says about God, how it meets us in Christ, and one concrete application.',
};

const audiencePrompts: Record<DevotionAudience, string> = {
  everyone: '',
  youth: 'The readers are teenagers and young adults. Use plain words and situations they know, such as school, friendship, work and life online. Do not talk down to them or use slang.',
  family: 'A family will read this aloud together, including young children. Use short, simple sentences. Make the application something they can do together, and ask a question that both a child and an adult can answer.',
  bereaved: 'The readers are grieving a death. Be gentle and unhurried. Do not explain why the person died, tell readers how they should feel, or suggest that faith ends grief. Offer God’s nearness and the hope of the resurrection, and keep any application small.',
};

const languagePrompts: Record<DevotionLanguage, string> = {
  en: '',
  tw: 'Write every field except scripture in natural Asante Twi, as spoken in the Methodist Church Ghana. Use standard Akan spelling, including ɛ and ɔ, and do not mix in English. Keep the scripture reference in English.',
  fat: 'Write every field except scripture in natural Fante (Mfantse), as spoken in the Methodist Church Ghana. Use Fante words and spelling, not Asante or Akuapem Twi, including ɛ and ɔ, and do not mix in English. Keep the scripture reference in English.',
};

export const stylePrompt = (style: DevotionStyle) => [
  lengthPrompts[style.length], audiencePrompts[style.audience], languagePrompts[style.language],
].filter(Boolean).join('\n');
