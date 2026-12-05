import { devotionParagraphs } from './devotionParagraphs';
import type { DevotionalResponse } from '../services/geminiService';

const width = 1080;
const height = 1920;
const inset = 70;
const textWidth = width - inset * 2;
const contentTop = 255;


const styles = {
  title: { font: 'bold 68px Georgia, serif', height: 82, color: '#203837' },
  scripture: { font: 'italic 46px Georgia, serif', height: 59, color: '#226555' },
  body: { font: '52px Georgia, serif', height: 64, color: '#203837' },
  label: { font: 'bold 29px Arial, sans-serif', height: 47, color: '#226555' },
};
type Style = keyof typeof styles;

function wrap(ctx: CanvasRenderingContext2D, paragraph: string): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of paragraph.trim().split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (ctx.measureText(next).width <= textWidth) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (line && ctx.measureText(line + char).width > textWidth) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Prefer complete sentences when shortening an older or prepared reading.
function fitLines(ctx: CanvasRenderingContext2D, text: string, limit: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  const lines = wrap(ctx, clean);
  if (lines.length <= limit) return lines;

  const sentences = clean.match(/[^.!?]+[.!?]+(?:[”’"']+)?(?=\s|$)/gu) || [];
  let excerpt = '';
  for (const sentence of sentences) {
    const next = (excerpt + ' ' + sentence.trim()).trim();
    if (wrap(ctx, next).length > limit) break;
    excerpt = next;
  }
  if (excerpt) return wrap(ctx, excerpt);

  const visible = lines.slice(0, limit);
  let last = visible[limit - 1];
  while (last && ctx.measureText(last + '…').width > textWidth) {
    const cut = last.lastIndexOf(' ');
    last = cut > 0 ? last.slice(0, cut) : Array.from(last).slice(0, -1).join('');
  }
  visible[limit - 1] = last + '…';
  return visible;
}

export async function createDevotionCard(devotion: DevotionalResponse): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image creation is unavailable.');

  const date = new Date(devotion.date + 'T12:00:00');
  const dateLabel = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-CA', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  });
  ctx.fillStyle = '#f9f5e9';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#153e39';
  ctx.fillRect(0, 0, width, 207);
  ctx.fillStyle = '#d9af6a';
  ctx.fillRect(inset, 110, 64, 5);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = 'bold 35px Arial, sans-serif';
  ctx.fillStyle = '#fff8e6';
  ctx.fillText('SCRIPTURE DEVOTION', inset, 55);
  ctx.font = '34px Georgia, serif';
  ctx.fillStyle = '#eee4d0';
  ctx.fillText(dateLabel, inset, 138);

  let paragraphs = devotionParagraphs(devotion.cardReflection || devotion.content);
  if (paragraphs.length < 2) paragraphs = devotionParagraphs(devotion.content);
  const blocks: [string, Style, number, number][] = [
    [devotion.title, 'title', 2, 10],
    [devotion.scripture, 'scripture', 2, 28],
    [paragraphs[0] || '', 'body', 6, 20],
    [paragraphs.slice(1).join(' '), 'body', 6, 28],
    ['REFLECTION', 'label', 1, 2],
    [devotion.reflectionQuestion, 'body', 4, 24],
    ['PRAYER', 'label', 1, 2],
    [devotion.prayer, 'body', 5, 0],
  ];
  // Measure the actual words before drawing. Keep normal readings complete and
  // use the largest type that leaves space for both closing sections.
  for (const scale of [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7]) {
    let y = contentTop;
    const lines = [];
    for (const [value, style, limit, gap] of blocks) {
      const font = styles[style].font.replace(/(\d+)px/, (_, n) => Math.round(Number(n) * scale) + 'px');
      ctx.font = font;
      const rows = scale === 0.7 ? fitLines(ctx, value, limit) : wrap(ctx, value.replace(/\s+/g, ' ').trim());
      for (const row of rows) {
        lines.push({ row, font, color: styles[style].color, y });
        y += Math.ceil(styles[style].height * scale);
      }
      y += gap;
    }
    if (y > 1695) continue;
    for (const line of lines) {
      ctx.font = line.font;
      ctx.fillStyle = line.color;
      ctx.fillText(line.row, inset, line.y);
    }
    break;
  }

  ctx.fillStyle = '#bba87a';
  ctx.fillRect(inset, 1710, textWidth, 2);
  ctx.fillStyle = '#28564b';
  ctx.font = 'italic 36px Georgia, serif';
  ctx.fillText('Rev C. K. Coffie', inset, 1746);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
    result => result ? resolve(result) : reject(new Error('Unable to create card image.')),
    'image/jpeg', 0.92
  ));
  return new File([blob], `devotion-${devotion.date}.jpg`, { type: 'image/jpeg' });
}
