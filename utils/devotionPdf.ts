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
  function section(label: string, body: string, color: string) {
    reserve(23);
    pdf.setDrawColor(color);
    pdf.line(margin, y, width - margin, y);
    y += 6;
    text(label, 10, 'bold', color);
    text(body, 11, 'normal', '#374151');
  }
  text(reading.title.toUpperCase(), 15, 'bold', '#111827', true);
  text(dateLabel, 10, 'normal', '#596474', true);
  text(reading.scripture, 12, 'bold', '#7f1d1d', true);
  y += 2;
  text(reading.content, 11, 'normal', '#374151');
  section('REFLECTION', reading.reflectionQuestion, '#294e87');
  section('PRAYER', reading.prayer, '#374151');
  text('Rev C. K. Coffie', 10, 'italic', '#596474', true);
  return pdf;
}
