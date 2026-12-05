import { devotionParagraphs } from './devotionParagraphs';
import { jsPDF } from 'jspdf';
import type { DevotionalResponse } from '../services/geminiService';

export function createDevotionPdf(reading: DevotionalResponse, dateLabel: string) {
  const pdf = new jsPDF({ format: 'a5', orientation: 'portrait', unit: 'mm' });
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
  function text(value: string, size: number, style: string, color: string, centered = false) {
    pdf.setFont('helvetica', style);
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
  function section(label: string, body: string, ink: string, fill: string) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    const lines: string[] = pdf.splitTextToSize(body, width - 2 * margin - 12);
    while (lines.length) {
      reserve(25);
      const count = Math.max(1, Math.floor((height - margin - y - 14) / 5));
      const chunk = lines.splice(0, count);
      const boxHeight = 14 + chunk.length * 5;
      pdf.setFillColor(fill);
      pdf.roundedRect(margin, y, width - margin * 2, boxHeight, 2, 2, 'F');
      pdf.setFillColor(ink);
      pdf.rect(margin, y + 3, 1, boxHeight - 6, 'F');
      pdf.setTextColor(ink);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text(label, margin + 5, y + 7);
      pdf.setTextColor('#223630');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(11);
      chunk.forEach((line, index) => pdf.text(line, margin + 5, y + 14 + index * 5));
      y += boxHeight + 3;
    }
  }
  text('SCRIPTURE DEVOTION', 9, 'bold', '#477061', true);
  text(reading.title, 19, 'bold', '#173f35', true);
  text(dateLabel, 10, 'normal', '#596474', true);
  text(reading.scripture, 12, 'bold', '#7f1d1d', true);
  y += 2;
  for (const paragraph of devotionParagraphs(reading.content)) text(paragraph, 11, 'normal', '#374151');
  section('REFLECTION', reading.reflectionQuestion, '#275b4a', '#eaf3ee');
  section('PRAYER', reading.prayer, '#75551d', '#f9f2df');
  text('Rev C. K. Coffie', 10, 'italic', '#596474', true);
  return pdf;
}
