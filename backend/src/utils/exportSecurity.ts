import type { Response } from 'express';
import { ValidationError } from '../utils/errors.js';

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '/': '&#x2F;',
};

/**
 * Escapes untrusted database or query strings before interpolating into HTML report exports.
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).replace(/[&<>"'/]/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

const FORMULA_TRIGGER_RE = /^[\s]*[=+\-@\t\r]/;

/**
 * Mitigates CSV / Excel formula injection (CWE-1236) and safely quotes fields.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '""';
  }
  let text = String(value);
  if (FORMULA_TRIGGER_RE.test(text)) {
    text = `'${text}`;
  }
  const escapedQuotes = text.replace(/"/g, '""');
  return `"${escapedQuotes}"`;
}

export function buildSafeCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','));
  return [headerLine, ...dataLines].join('\n');
}

export type ExportFormat = 'csv' | 'html';

export function validateExportFormat(format: unknown): ExportFormat {
  const normalized = String(format ?? 'csv').trim().toLowerCase();
  if (normalized !== 'csv' && normalized !== 'html') {
    throw new ValidationError('Unsupported export format. Allowed formats: csv, html.');
  }
  return normalized;
}

const ALLOWED_EXPORT_CONTENT_TYPES = new Map<ExportFormat | 'txt', string>([
  ['csv', 'text/csv; charset=utf-8'],
  ['html', 'text/html; charset=utf-8'],
  ['txt', 'text/plain; charset=utf-8'],
]);

export function getSafeExportContentType(kind: ExportFormat | 'txt'): string {
  const contentType = ALLOWED_EXPORT_CONTENT_TYPES.get(kind);
  if (!contentType) {
    throw new ValidationError('Unsupported export content type.');
  }
  return contentType;
}

export function sanitizeExportFilename(rawBaseName: string, ext: ExportFormat | 'txt'): string {
  const cleanBase =
    rawBaseName
      .trim()
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/\.{2,}/g, '_')
      .replace(/^[._-]+/, '') || 'bright-grid-export';
  const stripped = cleanBase.replace(/\.(csv|html|txt)$/i, '');
  return `${stripped}.${ext}`;
}

export function sendSafeExport(
  res: Response,
  options: {
    format: ExportFormat | 'txt';
    filenameBase: string;
    content: string;
  },
): void {
  const contentType = getSafeExportContentType(options.format);
  const safeFilename = sanitizeExportFilename(options.filenameBase, options.format);

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  if (options.format === 'html') {
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
  }
  res.status(200).send(options.content);
}
