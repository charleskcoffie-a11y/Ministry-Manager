import { devotionIcons } from './devotionIcons';
import { devotionParagraphs } from './devotionParagraphs';
import { devotionLabels } from './devotionStyles';
import type { DevotionalResponse } from '../services/geminiService';

const width = 1080;
const height = 1920;
const inset = 76;
const textWidth = width - inset * 2;
const footerTop = 1822;

const paper = '#fffaf0';
const ink = '#1f2a2c';
const sans = 'Inter, "Devotion Sans", Arial, sans-serif';
const serif = 'Fraunces, "Devotion Serif", Georgia, serif';

type Motif = 'sun' | 'star' | 'cross' | 'crosses' | 'sunrise' | 'flame' | 'dusk';
interface Theme {
  name: string;
  motif: Motif;
  sky: [string, string, string];
  hills: [string, string];
  accent: string;
  glow: string;
  tint: string;
}

// The colours follow the church season. The sky is dark behind the title so white text stays readable.
const themes: Record<string, Theme> = {
  ORDINARY_TIME: { name: 'Daily Devotion', motif: 'sun', sky: ['#07332e', '#16695a', '#f3b65f'], hills: ['#1c7a5f', '#0f5142'], accent: '#12594a', glow: '#ffd98a', tint: '#e6f0e4' },
  EPIPHANY: { name: 'Epiphany', motif: 'star', sky: ['#04263b', '#0d6675', '#f6c878'], hills: ['#157b82', '#0a4f5c'], accent: '#0b5563', glow: '#ffe3a3', tint: '#e1eff0' },
  ADVENT: { name: 'Advent', motif: 'star', sky: ['#150f3d', '#473592', '#ee9dbb'], hills: ['#5a48a8', '#2f2470'], accent: '#3b2d86', glow: '#ffe1b0', tint: '#ebe7f6' },
  CHRISTMAS: { name: 'Christmas', motif: 'star', sky: ['#07163f', '#24377f', '#f0ae64'], hills: ['#33549c', '#142a63'], accent: '#9b1f35', glow: '#ffe6a6', tint: '#f8e8e2' },
  LENT: { name: 'Lent', motif: 'cross', sky: ['#260d3b', '#6a2c75', '#f09c70'], hills: ['#7a3a80', '#431a55'], accent: '#5a2468', glow: '#ffd3a3', tint: '#f1e6f1' },
  HOLY_WEEK: { name: 'Holy Week', motif: 'crosses', sky: ['#2b0710', '#861c2a', '#f18d50'], hills: ['#8f2a30', '#4d0f1a'], accent: '#7d1826', glow: '#ffc68a', tint: '#f8e6e0' },
  EASTER: { name: 'Easter', motif: 'sunrise', sky: ['#8f2d0c', '#e06f1f', '#ffdf8c'], hills: ['#5b9a4b', '#2f6f3f'], accent: '#b04a10', glow: '#fff1bd', tint: '#fdeed2' },
  PENTECOST: { name: 'Pentecost', motif: 'flame', sky: ['#5c0710', '#c62f1d', '#ffb347'], hills: ['#c33a22', '#7d1418'], accent: '#a82018', glow: '#ffe08f', tint: '#fde8da' },
};
const comfort: Theme = {
  name: 'Comfort', motif: 'dusk', sky: ['#17263a', '#46637f', '#f1cda4'], hills: ['#55748c', '#2b465c'], accent: '#2f4d66', glow: '#ffe9cc', tint: '#e7edf1',
};

type Ctx = CanvasRenderingContext2D;

function wrap(ctx: Ctx, text: string, limit = textWidth): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (ctx.measureText(next).width <= limit) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (line && ctx.measureText(line + char).width > limit) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Prefer complete sentences when a text is too long even at the smallest size.
function shorten(ctx: Ctx, text: string, limit: number, maxLines: number): string[] {
  const lines = wrap(ctx, text, limit);
  if (lines.length <= maxLines) return lines;
  let excerpt = '';
  for (const sentence of text.match(/[^.!?]+[.!?]+(?:[”’"']+)?(?=\s|$)/gu) || []) {
    const next = (excerpt + ' ' + sentence.trim()).trim();
    if (wrap(ctx, next, limit).length > maxLines) break;
    excerpt = next;
  }
  if (excerpt) return wrap(ctx, excerpt, limit);
  const visible = lines.slice(0, maxLines);
  while (visible[maxLines - 1] && ctx.measureText(visible[maxLines - 1] + '…').width > limit) {
    visible[maxLines - 1] = visible[maxLines - 1].slice(0, -1);
  }
  visible[maxLines - 1] += '…';
  return visible;
}

function drawCross(ctx: Ctx, x: number, base: number, size: number, color: string) {
  const bar = size * 0.12;
  ctx.fillStyle = color;
  ctx.fillRect(x - bar / 2, base - size, bar, size);
  ctx.fillRect(x - size * 0.3, base - size * 0.72, size * 0.6, bar);
}

function drawStar(ctx: Ctx, x: number, y: number, long: number, short: number) {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const reach = i % 2 ? short : i % 4 ? long * 0.45 : long;
    const angle = i * Math.PI / 8 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHill(ctx: Ctx, color: string, left: number, middle: number, right: number, bottom: number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, left);
  ctx.bezierCurveTo(width * 0.28, middle, width * 0.62, middle + (right - left) * 0.2, width, right);
  ctx.lineTo(width, bottom);
  ctx.lineTo(0, bottom);
  ctx.fill();
}

/** Paints the sky, the season's symbol and the hills. The nearest hill is the page the reading sits on. */
function drawScene(ctx: Ctx, theme: Theme, horizon: number) {
  const { motif } = theme;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, theme.sky[0]);
  sky.addColorStop(0.62, theme.sky[1]);
  sky.addColorStop(1, theme.sky[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon);

  const x = 930;
  const y = motif === 'star' ? horizon - 106 : horizon - 60;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 340);
  glow.addColorStop(0, theme.glow);
  glow.addColorStop(1, `${theme.glow}00`);
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, horizon);

  if (motif === 'star' || motif === 'dusk') {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 46; i++) {
      ctx.globalAlpha = 0.25 + (i * 7 % 10) / 18;
      ctx.beginPath();
      ctx.arc((i * 397 + 61) % width, (i * 211 + 37) % (horizon * 0.72), 1.5 + i % 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (motif === 'sun' || motif === 'sunrise') {
    ctx.fillStyle = theme.glow;
    ctx.globalAlpha = 0.16;
    for (let i = 0; i < 24; i += 2) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, 1300, i * Math.PI / 12, (i + 1) * Math.PI / 12);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = theme.glow;
  if (motif === 'star') {
    drawStar(ctx, x, y, 74, 9);
  } else if (motif === 'flame') {
    for (const [size, color] of [[0.47, '#ffcf5c'], [0.29, '#fff3c9']] as const) {
      const base = y + 26;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + 10 * size, base - 300 * size);
      ctx.bezierCurveTo(x + 40 * size, base - 200 * size, x + 130 * size, base - 150 * size, x + 95 * size, base - 45 * size);
      ctx.bezierCurveTo(x + 70 * size, base + 22 * size, x - 75 * size, base + 22 * size, x - 98 * size, base - 48 * size);
      ctx.bezierCurveTo(x - 120 * size, base - 130 * size, x - 30 * size, base - 170 * size, x + 10 * size, base - 300 * size);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.arc(x, y, motif === 'sunrise' ? 56 : 46, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHill(ctx, theme.hills[0], horizon - 46, horizon - 88, horizon - 28, horizon + 24);
  if (motif === 'cross' || motif === 'sunrise') drawCross(ctx, x, horizon - 38, 102, theme.hills[1]);
  if (motif === 'crosses') {
    drawCross(ctx, x, horizon - 38, 104, theme.hills[1]);
    drawCross(ctx, x - 64, horizon - 42, 72, theme.hills[1]);
    drawCross(ctx, x + 64, horizon - 34, 72, theme.hills[1]);
  }
  drawHill(ctx, theme.hills[1], horizon - 14, horizon - 28, horizon - 56, horizon + 36);
  drawHill(ctx, paper, horizon - 3, horizon + 20, horizon - 24, height);
}

function drawIcon(ctx: Ctx, name: 'Reflection' | 'Prayer', x: number, y: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.6, 1.6);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [op, p] of devotionIcons[name]) {
    if (op === 'm') ctx.moveTo(p[0], p[1]);
    else if (op === 'l') ctx.lineTo(p[0], p[1]);
    else ctx.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
  }
  ctx.stroke();
  ctx.restore();
}

let fonts: Promise<unknown> | undefined;
function loadFonts(text: string) {
  const face = (family: string, file: string, weight: string, style = 'normal') => {
    const font = new FontFace(family, `url(${import.meta.env.BASE_URL}fonts/${file})`, { weight, style });
    return font.load().then(loaded => document.fonts.add(loaded));
  };
  // If a font cannot be fetched the card is still drawn with the next one in the list.
  fonts ||= Promise.allSettled([
    face('Fraunces', 'fraunces-latin-700-normal.woff2', '700'),
    face('Devotion Serif', 'DevotionSerif-Bold.ttf', '700'),
    face('Devotion Serif', 'DevotionSerif-Regular.ttf', '400'),
    face('Devotion Serif', 'DevotionSerif-Italic.ttf', '400', 'italic'),
    face('Devotion Sans', 'DevotionSans-Regular.ttf', '400'),
    face('Devotion Sans', 'DevotionSans-Bold.ttf', '700'),
  ]);
  const inter = ['500', '700'].map(weight => document.fonts.load(`${weight} 40px Inter`, text));
  return Promise.race([
    Promise.allSettled([fonts, ...inter]),
    new Promise(resolve => setTimeout(resolve, 4000)),
  ]);
}

/** Whether there is a separate short text, so that the full devotion is a real alternative that fits. */
export const hasFullCard = (devotion: DevotionalResponse) =>
  !!devotion.cardReflection?.trim() && devotion.style?.length !== 'long';

export async function createDevotionCard(
  devotion: DevotionalResponse, passage: { text: string; translation: string } | null, full = false,
): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image creation is unavailable.');

  const labels = devotionLabels[devotion.style?.language || 'en'];
  const paragraphs = devotionParagraphs(!full && devotion.cardReflection?.trim() || devotion.content);
  const { title, scripture, reflectionQuestion: question, prayer } = devotion;
  await loadFonts([title, scripture, ...paragraphs, question, prayer, labels.reflection, labels.prayer].join(' '));

  const theme = devotion.style?.audience === 'bereaved' ? comfort
    : themes[devotion.seasonId || ''] || themes.ORDINARY_TIME;
  const date = new Date(devotion.date + 'T12:00:00');
  const dateLabel = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-CA', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  });
  const tag = devotion.calendarTag && devotion.calendarTag !== 'Daily Word' ? devotion.calendarTag
    : theme === comfort ? 'Scripture Devotion' : theme.name;

  // Akan letters are not in Fraunces, so set the whole title in one font rather than mixing two.
  const titleFamily = /[^\u0000-\u00ff‘’“”–—…]/u.test(title) ? '"Devotion Serif", Georgia, serif' : serif;
  // One line keeps the banner small, so try that before wrapping. The limit leaves room for the picture on the right.
  let titleSize = 0;
  let titleLines: string[] = [];
  for (const [size, most] of [[78, 1], [72, 1], [66, 1], [60, 1], [74, 2], [66, 2], [60, 3], [52, 4]]) {
    titleSize = size;
    ctx.font = `700 ${size}px ${titleFamily}`;
    titleLines = wrap(ctx, title, 770);
    if (titleLines.length <= most) break;
  }
  const titleHeight = Math.round(titleSize * 1.08);
  const titleTop = 122;
  const horizon = titleTop + titleLines.length * titleHeight + 88;

  // Use the largest text that fits. The scripture is always complete; only the devotion is ever shortened.
  const panelPad = 34;
  const room = footerTop - 24 - horizon - 48;
  const measure = (size: number, last: boolean) => {
    const verseFont = `400 ${Math.round(size * 1.1)}px "Devotion Serif", Georgia, serif`;
    const bodyFont = `500 ${size}px ${sans}`;
    const questionFont = `700 ${Math.round(size * 1.04)}px ${sans}`;
    const prayerFont = `italic 400 ${Math.round(size * 1.08)}px "Devotion Serif", Georgia, serif`;
    const lead = Math.round(size * 1.36);
    const rows = (font: string, text: string, limit: number) => {
      ctx.font = font;
      return wrap(ctx, text, limit);
    };
    const verseRows = passage ? rows(verseFont, passage.text, textWidth - 40) : [];
    const body = paragraphs.length > 2 ? [paragraphs[0], paragraphs.slice(1).join(' ')] : paragraphs;
    const questionRows = rows(questionFont, question, textWidth - panelPad * 2);
    const prayerRows = rows(prayerFont, prayer, textWidth - panelPad * 2);
    const panels = (questionRows.length + prayerRows.length) * lead + 2 * (panelPad * 2 + 50);
    const fixed = (verseRows.length + 1) * lead + 34 + (body.length - 1) * size * 0.5 + panels + 54;
    const perParagraph = Math.max(1, Math.floor((room - fixed) / lead / body.length));
    ctx.font = bodyFont;
    const bodyRows = body.map(text => last ? shorten(ctx, text, textWidth, perParagraph) : wrap(ctx, text));
    const total = bodyRows.flat().length * lead + fixed;
    return { size, lead, bodyFont, questionFont, prayerFont, verseFont, verseRows, bodyRows, questionRows, prayerRows, total };
  };
  let size = 50;
  while (size > 30 && measure(size, false).total > room) size -= 2;
  const text = measure(size, size === 30);
  const spare = Math.max(0, room - text.total);
  const gap = Math.min(60, spare / 5);

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  drawScene(ctx, theme, horizon);
  ctx.textBaseline = 'top';

  // Season and date
  ctx.font = `700 30px ${sans}`;
  const tagText = tag.toUpperCase();
  const tagWidth = ctx.measureText(tagText).width + 56;
  ctx.fillStyle = theme.glow;
  ctx.beginPath();
  ctx.roundRect(inset, 44, tagWidth, 54, 27);
  ctx.fill();
  ctx.fillStyle = theme.sky[0];
  ctx.fillText(tagText, inset + 28, 57);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = `500 32px ${sans}`;
  ctx.fillText(dateLabel, width - inset, 56);
  ctx.textAlign = 'left';

  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 18;
  ctx.font = `700 ${titleSize}px ${titleFamily}`;
  titleLines.forEach((line, i) => ctx.fillText(line, inset, titleTop + i * titleHeight));
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  let y = horizon + 48 + gap;
  const verseTop = y;
  ctx.font = text.verseFont;
  ctx.fillStyle = theme.accent;
  for (const row of text.verseRows) {
    ctx.fillText(row, inset + 40, y);
    y += text.lead;
  }
  ctx.font = `700 ${text.size}px ${sans}`;
  ctx.fillText(passage ? `${scripture} (${passage.translation})` : scripture, inset + 40, y + 6, textWidth - 40);
  y += text.lead + 6;
  ctx.fillStyle = theme.glow;
  ctx.beginPath();
  ctx.roundRect(inset, verseTop - 2, 10, y - verseTop, 5);
  ctx.fill();
  y += 28 + gap;

  ctx.font = text.bodyFont;
  ctx.fillStyle = ink;
  text.bodyRows.forEach((rows, i) => {
    if (i) y += text.size * 0.5;
    for (const row of rows) {
      ctx.fillText(row, inset, y);
      y += text.lead;
    }
  });

  const panel = (name: 'Reflection' | 'Prayer', label: string, rows: string[], font: string, fill: string, color: string, labelColor: string) => {
    const boxHeight = panelPad * 2 + 50 + rows.length * text.lead;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(inset, y, textWidth, boxHeight, 36);
    ctx.fill();
    drawIcon(ctx, name, inset + panelPad, y + panelPad - 4, labelColor);
    ctx.fillStyle = labelColor;
    ctx.font = `700 28px ${sans}`;
    ctx.fillText(label.toUpperCase(), inset + panelPad + 54, y + panelPad + 2);
    ctx.fillStyle = color;
    ctx.font = font;
    rows.forEach((row, i) => ctx.fillText(row, inset + panelPad, y + panelPad + 52 + i * text.lead));
    y += boxHeight;
  };
  y += 32 + gap;
  panel('Reflection', labels.reflection, text.questionRows, text.questionFont, theme.accent, '#ffffff', theme.glow);
  y += 22 + gap / 2;
  panel('Prayer', labels.prayer, text.prayerRows, text.prayerFont, theme.tint, ink, theme.accent);

  ctx.textAlign = 'center';
  ctx.fillStyle = theme.accent;
  ctx.font = `700 34px ${serif}`;
  ctx.fillText('Rev C. K. Coffie', width / 2, footerTop);

  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
    result => result ? resolve(result) : reject(new Error('Unable to create card image.')),
    'image/jpeg', 0.92,
  ));
  return new File([blob], `devotion-${devotion.date}.jpg`, { type: 'image/jpeg' });
}
