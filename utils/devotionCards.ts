import { devotionIcons } from './devotionIcons';
import { devotionParagraphs } from './devotionParagraphs';
import { devotionLabels } from './devotionStyles';
import type { DevotionalResponse } from '../services/geminiService';

const width = 1080;
const height = 1920;
const inset = 70;
const textWidth = width - inset * 2;
const contentTop = 183;


const styles = {
  title: { font: 'bold 68px Georgia, serif', height: 82, color: '#203837' },
  scripture: { font: 'italic 46px Georgia, serif', height: 59, color: '#22594e' },
  body: { font: '48px Arial, sans-serif', height: 60, color: '#203837' },
  label: { font: 'bold 29px Arial, sans-serif', height: 47, color: '#22594e' },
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
  ctx.fillStyle = '#f1ead8';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#f9f5e9';
  ctx.beginPath();
  ctx.roundRect(22, 26, width - 44, height - 52, 38);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#153e39';
  ctx.fillRect(22, 26, width - 44, 137);
  ctx.fillStyle = '#d9af6a';
  ctx.fillRect(width / 2 - 28, 102, 56, 3);
  ctx.restore();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  ctx.font = 'bold 27px Arial, sans-serif';
  ctx.fillStyle = '#fff8e6';
  ctx.fillText('SCRIPTURE DEVOTION', width / 2, 69);
  ctx.font = '31px Georgia, serif';
  ctx.fillText(dateLabel, width / 2, 114);

  const labels = devotionLabels[devotion.style?.language || 'en'];
  // A long reading cannot fit on one card, so use the summary written for it.
  const paragraphs = devotionParagraphs(devotion.style?.length === 'long' && devotion.cardReflection || devotion.content);
  const blocks: [string, Style, number, number][] = [
    [devotion.title, 'title', 2, 53],
    [devotion.scripture, 'scripture', 2, 48],
    [paragraphs[0] || '', 'body', 7, 18],
    [paragraphs.slice(1).join(' '), 'body', 7, 45],
    [labels.reflection.toUpperCase(), 'label', 1, 2],
    [devotion.reflectionQuestion, 'body', 4, 48],
    [labels.prayer.toUpperCase(), 'label', 1, 2],
    [devotion.prayer, 'body', 5, 0],
  ];
  // Measure the actual words before drawing. Keep normal readings complete and
  // use the largest type that leaves space for both closing sections.
  for (const scale of [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7]) {
    let y = contentTop;
    const lines = [];
    const regions: {top: number; bottom: number}[] = [];
    for (const [index, [value, style, limit, gap]] of blocks.entries()) {
      const top = y;
      const font = styles[style].font.replace(/(\d+)px/, (_, n) => Math.round(Number(n) * scale) + 'px');
      ctx.font = font;
      const rows = scale === 0.7 ? fitLines(ctx, value, limit) : wrap(ctx, value.replace(/\s+/g, ' ').trim());
      for (const row of rows) {
        lines.push({ row, font, color: index === 4 || index === 5 ? '#204b41' : index === 6 ? '#203837' : styles[style].color, y, index });
        y += Math.ceil(styles[style].height * scale);
      }
      regions.push({top, bottom: y});
      y += gap;
    }
    if (y > 1778) continue;
    ctx.fillStyle = '#be9654';
    ctx.fillRect(width / 2 - 40, regions[0].bottom + 7, 80, 5);
    const panel = (top: number, bottom: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(inset - 24, top - 12, textWidth + 48, bottom - top + 28, 17);
      ctx.fill();
    };
    panel(regions[1].top, regions[1].bottom, '#f0e7d2');
    ctx.fillStyle = '#be9654';
    ctx.fillRect(inset - 24, regions[1].top - 12, 7, regions[1].bottom - regions[1].top + 28);
    panel(regions[4].top, regions[5].bottom, '#e7efe6');
    panel(regions[6].top, regions[7].bottom, '#f1ead8');
    for (const [i, label] of [[4, 'Reflection'], [6, 'Prayer']] as const) {
      ctx.save();
      ctx.translate(inset, regions[i].top);
      ctx.scale(1.35, 1.35);
      ctx.strokeStyle = label === 'Prayer' ? '#be9654' : '#326c5d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [op, p] of devotionIcons[label]) {
        if (op === 'm') ctx.moveTo(p[0], p[1]);
        else if (op === 'l') ctx.lineTo(p[0], p[1]);
        else ctx.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
      }
      ctx.stroke();
      ctx.restore();
    }
    for (const line of lines) {
      ctx.font = line.font;
      ctx.fillStyle = line.color;
      ctx.textAlign = line.index === 0 ? 'center' : 'left';
      ctx.fillText(line.row, line.index === 0 ? width / 2 : line.index === 4 || line.index === 6 ? inset + 45 : inset, line.y);
    }
    break;
  }

  ctx.fillStyle = '#bba87a';
  ctx.fillRect(inset, 1806, textWidth, 2);
  ctx.fillStyle = '#28564b';
  ctx.font = 'italic 36px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Rev C. K. Coffie', width / 2, 1826);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
    result => result ? resolve(result) : reject(new Error('Unable to create card image.')),
    'image/jpeg', 0.92
  ));
  return new File([blob], `devotion-${devotion.date}.jpg`, { type: 'image/jpeg' });
}
