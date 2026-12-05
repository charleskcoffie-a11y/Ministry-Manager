import type { DevotionalResponse } from '../services/geminiService';

const width = 1080;
const height = 1920;
const inset = 92;
const textWidth = width - inset * 2;
const contentTop = 330;


const styles = {
  title: { font: 'bold 68px Georgia, serif', height: 82, color: '#203837' },
  scripture: { font: 'italic 46px Georgia, serif', height: 59, color: '#226555' },
  body: { font: '46px Georgia, serif', height: 61, color: '#203837' },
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
  ctx.fillRect(0, 0, width, 262);
  ctx.fillStyle = '#d9af6a';
  ctx.fillRect(inset, 155, 64, 5);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = 'bold 35px Arial, sans-serif';
  ctx.fillStyle = '#fff8e6';
  ctx.fillText('SCRIPTURE DEVOTION', inset, 96);
  ctx.font = '34px Georgia, serif';
  ctx.fillStyle = '#eee4d0';
  ctx.fillText(dateLabel, inset, 185);

  let y = contentTop;
  const block = (text: string, style: Style, maxLines: number, gap: number) => {
    ctx.font = styles[style].font;
    ctx.fillStyle = styles[style].color;
    for (const line of fitLines(ctx, text, maxLines)) {
      ctx.fillText(line, inset, y);
      y += styles[style].height;
    }
    y += gap;
  };
  block(devotion.title, 'title', 2, 24);
  block(devotion.scripture, 'scripture', 3, 40);
  block(devotion.cardReflection || devotion.content, 'body', 8, 42);
  block('PRAYER', 'label', 1, 4);
  block(devotion.prayer, 'body', 4, 0);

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
