import type { DevotionalResponse } from '../services/geminiService';

const width = 1080;
const height = 1920;
const inset = 92;
const textWidth = width - inset * 2;
const contentTop = 330;
const contentBottom = 1654;

const styles = {
  title: { font: 'bold 68px Georgia, serif', height: 82, color: '#203837' },
  scripture: { font: 'italic 46px Georgia, serif', height: 59, color: '#226555' },
  body: { font: '46px Georgia, serif', height: 61, color: '#203837' },
  label: { font: 'bold 29px Arial, sans-serif', height: 47, color: '#226555' },
};
type Style = keyof typeof styles;
type Line = { text: string; style: Style; y: number };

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

export async function createDevotionCards(devotion: DevotionalResponse): Promise<File[]> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image creation is unavailable.');

  const pages: Line[][] = [[]];
  let y = contentTop;
  const nextPage = () => {
    pages.push([]);
    y = contentTop;
  };
  const addBlock = (text: string, style: Style, gap: number, heading?: string) => {
    if (heading) {
      if (y + styles.label.height + styles[style].height > contentBottom) nextPage();
      pages[pages.length - 1].push({ text: heading, style: 'label', y });
      y += styles.label.height;
    }
    ctx.font = styles[style].font;
    for (const paragraph of text.trim().split(/\n+/)) {
      for (const row of wrap(ctx, paragraph)) {
        if (y + styles[style].height > contentBottom) nextPage();
        pages[pages.length - 1].push({ text: row, style, y });
        y += styles[style].height;
      }
      y += 12;
    }
    y += gap;
  };
  addBlock(devotion.title, 'title', 14);
  addBlock(devotion.scripture, 'scripture', 32);
  addBlock(devotion.content, 'body', 32);
  addBlock(devotion.reflectionQuestion, 'body', 32, 'REFLECTION');
  addBlock(devotion.prayer, 'body', 0, 'PRAYER');

  const date = new Date(devotion.date + 'T12:00:00');
  const dateLabel = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-CA', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  });
  const files: File[] = [];
  for (const [i, page] of pages.entries()) {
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

    for (const line of page) {
      ctx.fillStyle = styles[line.style].color;
      ctx.font = styles[line.style].font;
      ctx.fillText(line.text, inset, line.y);
    }
    ctx.fillStyle = '#bba87a';
    ctx.fillRect(inset, 1710, textWidth, 2);
    ctx.fillStyle = '#28564b';
    ctx.font = 'italic 36px Georgia, serif';
    ctx.fillText('Rev C. K. Coffie', inset, 1746);
    if (pages.length > 1) {
      ctx.font = '30px Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${i + 1} / ${pages.length}`, width - inset, 1750);
    }

    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      result => result ? resolve(result) : reject(new Error('Unable to create card image.')),
      'image/jpeg', 0.92
    ));
    files.push(new File([blob], `devotion-${devotion.date}-${String(i + 1).padStart(2, '0')}.jpg`, {
      type: 'image/jpeg'
    }));
  }
  return files;
}
