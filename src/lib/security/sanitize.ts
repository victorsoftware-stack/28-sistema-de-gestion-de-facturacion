/**
 * Sanitiza celdas CSV para prevenir CSV / Formula Injection (CWE-1236).
 * Cualquier valor que inicie con =, +, -, @, \t o \r se prefija con comilla simple.
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const trimmedStart = str.replace(/^[\u0000-\u001F]+/, '');
  const dangerous = /^[=+\-@\t\r]/.test(trimmedStart);
  const safe = dangerous ? `'${str}` : str;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Construye un documento CSV completo con BOM UTF-8 para compatibilidad con Excel.
 */
export function buildCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(sanitizeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(sanitizeCsvCell).join(','));
  return '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
}

/**
 * Elimina caracteres de control peligrosos antes de renderizar en PDF o texto plano.
 */
export function sanitizePlainText(input: string | null | undefined, maxLength = 500): string {
  if (!input) return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}
