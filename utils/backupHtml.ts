type Row = Record<string, unknown>;

export interface BackupSection {
  label: string;
  titleField?: string;
  dateField?: string;
  rows: Row[];
  children?: { label: string; titleField?: string; key: string; rows: Row[] }[];
}

interface BackupContents {
  createdAt: Date;
  includeCounseling: boolean;
  sections: BackupSection[];
  data: Record<string, Row[]>;
}

const HIDDEN_FIELDS = new Set(['id', 'user_id', 'created_at', 'updated_at']);

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const toLabel = (field: string) => {
  const words = field.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const formatDate = (value: unknown) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return String(value ?? '');
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { dateStyle: 'long' });
};

const isEmpty = (value: unknown): boolean =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.every(isEmpty)) ||
  (typeof value === 'object' && Object.values(value as object).every(isEmpty));

const renderValue = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `<ul>${value.filter((item) => !isEmpty(item)).map((item) => `<li>${renderValue(item)}</li>`).join('')}</ul>`;
  }
  if (value && typeof value === 'object') return renderFields(value as Row, []);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return escapeHtml(formatDate(value));
  return `<span class="text">${escapeHtml(String(value))}</span>`;
};

const renderFields = (row: Row, skip: (string | undefined)[]) => {
  const fields = Object.entries(row).filter(
    ([field, value]) => !HIDDEN_FIELDS.has(field) && !skip.includes(field) && !isEmpty(value)
  );
  if (!fields.length) return '';
  return `<dl>${fields.map(([field, value]) => `<dt>${escapeHtml(toLabel(field))}</dt><dd>${renderValue(value)}</dd>`).join('')}</dl>`;
};

const renderRecord = (row: Row, section: BackupSection) => {
  const title = section.titleField && !isEmpty(row[section.titleField]) ? String(row[section.titleField]) : '';
  const date = section.dateField && !isEmpty(row[section.dateField]) ? formatDate(row[section.dateField]) : '';
  const children = (section.children ?? []).map((child) => {
    const rows = child.rows.filter((item) => item[child.key] === row.id);
    if (!rows.length) return '';
    return `<h4>${escapeHtml(child.label)}</h4><ul>${rows.map((item) => `<li>${renderFields(item, [child.key])}</li>`).join('')}</ul>`;
  });

  return `<article>${title || date ? `<h3>${escapeHtml(title || date)}</h3>` : ''}${
    title && date ? `<p class="date">${escapeHtml(date)}</p>` : ''
  }${renderFields(row, [title ? section.titleField : undefined, section.dateField])}${children.join('')}</article>`;
};

const renderSection = (section: BackupSection, index: number) => {
  const { dateField } = section;
  const rows = dateField
    ? [...section.rows].sort((left, right) => String(right[dateField] ?? '').localeCompare(String(left[dateField] ?? '')))
    : section.rows;
  return `<section id="s${index}"><h2>${escapeHtml(section.label)} (${rows.length})</h2>${rows.map((row) => renderRecord(row, section)).join('')}</section>`;
};

/** A readable page of every record, with the same records as raw data inside it so they can be restored. */
export const buildBackupHtml = ({ createdAt, includeCounseling, sections, data }: BackupContents) => {
  const filled = sections.filter((section) => section.rows.length > 0);
  // "<" is escaped so that no record can close the script element early.
  const json = JSON.stringify({ app: 'ministry-manager', version: 1, createdAt: createdAt.toISOString(), includeCounseling, data })
    .replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ministry Manager backup</title>
<style>
body { font: 16px/1.6 Georgia, serif; color: #1f2937; max-width: 46rem; margin: 0 auto; padding: 2rem 1rem; }
h1, h2, h3, h4, dt, nav { font-family: system-ui, sans-serif; line-height: 1.3; }
h2 { margin-top: 3rem; border-bottom: 2px solid #1e1b4b; padding-bottom: .25rem; }
h3 { margin: 0; font-size: 1.15rem; }
article { padding: 1.25rem 0; border-bottom: 1px solid #d1d5db; }
.date { margin: 0; color: #6b7280; }
dl { margin: .5rem 0; }
dt { font-size: .8rem; font-weight: 600; color: #4b5563; margin-top: .6rem; }
dd { margin: 0; }
.text { white-space: pre-wrap; overflow-wrap: anywhere; }
ul { margin: .25rem 0; padding-left: 1.25rem; }
@media print { h2 { break-before: page; } article { break-inside: avoid-page; } }
</style>
</head>
<body>
<h1>Ministry Manager backup</h1>
<p>Saved on ${escapeHtml(createdAt.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' }))}. ${
    includeCounseling ? 'This copy includes counseling notes. Keep it private.' : 'Counseling notes and counseling follow-ups are not in this copy.'
  }</p>
<nav><ul>${filled.map((section, index) => `<li><a href="#s${index}">${escapeHtml(section.label)}</a> (${section.rows.length})</li>`).join('')}</ul></nav>
${filled.map(renderSection).join('\n')}
<script type="application/json" id="ministry-manager-data">${json}</script>
</body>
</html>
`;
};
