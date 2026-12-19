export type DelimitedSeparator = ',' | '\t' | ';';

export interface DelimitedImportIssue {
  line: number;
  column?: string;
  reason: string;
}

export interface ParsedDelimitedRow {
  /** 1-based line in the source file where this row begins. */
  line: number;
  cells: string[];
}

export const UTF16_BOM_ERROR =
  'This file uses UTF-16 encoding. Save it as UTF-8 and try again.';

const DELIMITED_FILE_EXTENSIONS = ['csv', 'tab', 'tsv', 'txt'] as const;

export const DELIMITED_LIBRARY_FILE_FILTER = {
  name: 'Channel list',
  extensions: [...DELIMITED_FILE_EXTENSIONS],
} as const;

/** Reject UTF-16 BOM byte sequences before decoding. */
export function assertNotUtf16Bom(bytes: Uint8Array): void {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    throw new Error(UTF16_BOM_ERROR);
  }

  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    throw new Error(UTF16_BOM_ERROR);
  }
}

/** Decode UTF-8 delimited file bytes; rejects UTF-16 BOM and strips a UTF-8 BOM. */
export function decodeUtf8DelimitedText(bytes: Uint8Array): string {
  assertNotUtf16Bom(bytes);

  let offset = 0;

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    offset = 3;
  }

  return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(offset));
}

/** Strip a UTF-8 BOM when text was already decoded. */
export function prepareDelimitedText(text: string): string {
  let normalized = text;

  if (normalized.charCodeAt(0) === 0xfeff) {
    normalized = normalized.slice(1);
  }

  if (normalized.startsWith('\uFFFE') || normalized.includes('\u0000')) {
    throw new Error(UTF16_BOM_ERROR);
  }

  return normalized;
}

export function detectDelimiter(text: string): DelimitedSeparator {
  let comma = 0;
  let tab = 0;
  let semicolon = 0;
  let inQuotes = false;
  let sawNonBlank = false;
  let index = 0;

  while (index < text.length) {
    const char = text[index]!;

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          index += 2;
          continue;
        }

        inQuotes = false;
        index += 1;
        continue;
      }

      if (!/\s/.test(char)) {
        sawNonBlank = true;
      }

      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      index += 1;
      continue;
    }

    if (char === ',') {
      comma += 1;
      index += 1;
      continue;
    }

    if (char === '\t') {
      tab += 1;
      index += 1;
      continue;
    }

    if (char === ';') {
      semicolon += 1;
      index += 1;
      continue;
    }

    if (char === '\n' || char === '\r') {
      if (sawNonBlank) {
        return pickDelimiter(comma, tab, semicolon);
      }

      comma = 0;
      tab = 0;
      semicolon = 0;
      sawNonBlank = false;

      if (char === '\r' && text[index + 1] === '\n') {
        index += 1;
      }

      index += 1;
      continue;
    }

    if (!/\s/.test(char)) {
      sawNonBlank = true;
    }

    index += 1;
  }

  if (sawNonBlank) {
    return pickDelimiter(comma, tab, semicolon);
  }

  return ',';
}

function pickDelimiter(comma: number, tab: number, semicolon: number): DelimitedSeparator {
  const best = Math.max(comma, tab, semicolon);

  if (best === 0) {
    return ',';
  }

  if (comma === best) {
    return ',';
  }

  if (tab === best) {
    return '\t';
  }

  return ';';
}

export function parseDelimitedRows(text: string, delimiter: DelimitedSeparator): ParsedDelimitedRow[] {
  const rows: ParsedDelimitedRow[] = [];
  let cells: string[] = [];
  let field = '';
  let inQuotes = false;
  let index = 0;
  let line = 1;
  let rowStartLine = 1;

  while (index < text.length) {
    const char = text[index]!;

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }

        inQuotes = false;
        index += 1;
        continue;
      }

      field += char;

      if (char === '\n') {
        line += 1;
      } else if (char === '\r' && text[index + 1] !== '\n') {
        line += 1;
      }

      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      index += 1;
      continue;
    }

    if (char === delimiter) {
      cells.push(field);
      field = '';
      index += 1;
      continue;
    }

    if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') {
        index += 1;
      }

      cells.push(field);
      field = '';

      if (cells.some((value) => value.trim() !== '')) {
        rows.push({ line: rowStartLine, cells });
      }

      cells = [];
      line += 1;
      rowStartLine = line;
      index += 1;
      continue;
    }

    field += char;
    index += 1;
  }

  cells.push(field);

  if (cells.some((value) => value.trim() !== '')) {
    rows.push({ line: rowStartLine, cells });
  }

  return rows;
}

export function formatImportReportText(input: {
  imported: number;
  skipped: number;
  issues: readonly DelimitedImportIssue[];
}): string {
  const lines = [
    `Imported: ${input.imported}`,
    `Skipped: ${input.skipped}`,
    '',
    'Line | Column | Problem',
  ];

  for (const issue of input.issues) {
    const column = issue.column?.trim() || '—';
    lines.push(`${issue.line} | ${column} | ${issue.reason}`);
  }

  return lines.join('\n');
}
