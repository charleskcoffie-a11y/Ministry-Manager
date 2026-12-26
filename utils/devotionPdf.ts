import { devotionIcons } from './devotionIcons';
import { devotionParagraphs } from './devotionParagraphs';
import { jsPDF } from 'jspdf';
import { devotionLabels } from './devotionStyles';
import type { DevotionalResponse } from '../services/geminiService';

// The fonts built into PDF have no Akan letters such as ɛ and ɔ.
const needsEmbeddedFonts = (text: string) => /[^\u0000-\u00ff‘’“”–—…•]/u.test(text);

async function embedFonts(pdf: jsPDF) {
  await Promise.all(['Sans', 'Serif'].flatMap(family => ['Regular', 'Bold', 'Italic'].map(async style => {
    const file = `Devotion${family}-${style}.ttf`;
    const response = await fetch(`${import.meta.env.BASE_URL}fonts/${file}`);
    if (!response.ok) throw new Error('The Akan font could not be loaded.');
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    pdf.addFileToVFS(file, btoa(binary));
    pdf.addFont(file, `Devotion${family}`, style === 'Regular' ? 'normal' : style.toLowerCase());
  })));
}

export async function createDevotionPdf(reading: DevotionalResponse, dateLabel: string,
  passage: { text: string; translation: string } | null) {
  const scriptureText = passage ? `${passage.text}\n${reading.scripture} (${passage.translation})` : reading.scripture;
  const pdf = new jsPDF({ format: 'a5', orientation: 'portrait', unit: 'mm' });
  const labels = devotionLabels[reading.style?.language || 'en'];
  const embedded = needsEmbeddedFonts([reading.title, scriptureText, reading.content,
    reading.reflectionQuestion, reading.prayer, labels.reflection, labels.prayer].join(' '));
  if (embedded) await embedFonts(pdf);
  const setFont = (family: string, style: string) =>
    pdf.setFont(embedded ? (family === 'times' ? 'DevotionSerif' : 'DevotionSans') : family, style);
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  const margin = 14;
  let y = margin + 4;
  function reserve(space: number) {
    if (y + space > height - margin) {
      pdf.addPage();
      y = margin + 4;
    }
  }
  function text(value: string, size: number, style: string, color: string, centered = false, family = 'helvetica') {
    setFont(family, style);
    pdf.setFontSize(size);
    pdf.setTextColor(color);
    const leading = size * 0.46;
    for (const line of pdf.splitTextToSize(value, width - 2 * margin - 2)) {
      reserve(leading);
      pdf.text(line, centered ? width / 2 : margin, y, { align: centered ? 'center' : 'left' });
      y += leading;
    }
    y += 2;
  }
  function section(label: '' | 'Reflection' | 'Prayer', body: string, ink: string, fill: string) {
    setFont('helvetica', 'normal');
    const scripture = !label;
    const family = scripture || label === 'Prayer' ? 'times' : 'helvetica';
    const style = scripture || label === 'Reflection' ? 'italic' : 'normal';
    setFont(family, style);
    pdf.setFontSize(scripture ? 12 : 11);
    const lines: string[] = pdf.splitTextToSize(body, width - 2 * margin - 12);
    while (lines.length) {
      reserve(25);
      const count = Math.max(1, Math.floor((height - margin - y - 14) / 5));
      const chunk = lines.splice(0, count);
      const boxHeight = (scripture ? 8 : 14) + chunk.length * 5;
      pdf.setFillColor(fill);
      pdf.roundedRect(margin, y, width - margin * 2, boxHeight, 2, 2, 'F');
      pdf.setFillColor(ink);
      if (scripture) {
        pdf.setFillColor('#ef4444');
        pdf.rect(margin, y, 1.2, boxHeight, 'F');
      }
      pdf.setTextColor(ink);
      setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      if (label) {
        const x = margin + 5, top = y + 3;
        pdf.setDrawColor(label === 'Prayer' ? '#ef4444' : '#2563eb');
        pdf.setLineWidth(0.38);
        pdf.path(devotionIcons[label].map(([op, points]) => ({
          op, c: points.map((v, i) => (i % 2 ? top : x) + v * 0.19),
        }))).stroke();
        pdf.text(label === 'Prayer' ? labels.prayer : labels.reflection, margin + 12, y + 7);
      }
      pdf.setTextColor(ink);
      setFont(family, style);
      pdf.setFontSize(scripture ? 12 : 11);
      chunk.forEach((line, index) => pdf.text(line, margin + 5, y + (scripture ? 7 : 14) + index * 5));
      y += boxHeight + 3;
    }
  }
  text('SCRIPTURE DEVOTION', 9, 'bold', '#6b7280', true);
  text(dateLabel, 10, 'normal', '#596474', true);
  text(reading.title, 19, 'bold', '#111827', true, 'times');
  reserve(25);
  pdf.setFillColor('#ef4444');
  pdf.roundedRect(width / 2 - 7, y - 2, 14, 1, 0.5, 0.5, 'F');
  y += 3;
  section('', scriptureText, '#7f1d1d', '#fff1f2');
  y += 2;
  for (const paragraph of devotionParagraphs(reading.content)) text(paragraph, 11, 'normal', '#374151');
  section('Reflection', reading.reflectionQuestion, '#1e4081', '#eff6ff');
  section('Prayer', reading.prayer, '#374151', '#f3f4f6');
  text('Rev C. K. Coffie', 10, 'italic', '#596474', true);
  return pdf;
}
