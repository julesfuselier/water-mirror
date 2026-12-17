// CSV : variante standard (RFC 4180, virgules, point décimal, UTF-8) et variante Excel France
// (BOM UTF-8, point-virgule, virgule décimale) qui s'ouvre d'un double-clic avec les accents.

export type Cell = string | number | boolean | null | undefined;
export type CsvFormat = 'csv' | 'excel';

function cell(v: Cell, format: CsvFormat): string {
  if (v === null || v === undefined) return '';
  let s: string;
  if (typeof v === 'number') s = Number.isFinite(v) ? (format === 'excel' ? String(v).replace('.', ',') : String(v)) : '';
  else if (typeof v === 'boolean') s = v ? '1' : '0';
  else s = v;
  const sep = format === 'excel' ? ';' : ',';
  // formula injection: a cell starting with = + - @ would run in a spreadsheet
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return s.includes(sep) || s.includes('"') || s.includes('\n') || s.includes('\r') ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: Cell[][], format: CsvFormat = 'csv'): string {
  const sep = format === 'excel' ? ';' : ',';
  const lines = [headers, ...rows].map((r) => r.map((c) => cell(c, format)).join(sep));
  return (format === 'excel' ? '\uFEFF' : '') + lines.join('\r\n') + '\r\n';
}

export function csvResponse(body: string, filename: string): Response {
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  });
}

/** Rounds for export: keeps files readable without losing useful precision. */
export const r = (v: number | string | null | undefined, digits = 3) =>
  v === null || v === undefined || v === '' ? null : Math.round(Number(v) * 10 ** digits) / 10 ** digits;
