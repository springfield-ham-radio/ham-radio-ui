import { describe, expect, it } from 'vitest';
import {
  assertNotUtf16Bom,
  decodeUtf8DelimitedText,
  detectDelimiter,
  formatImportReportText,
  parseDelimitedRows,
  prepareDelimitedText,
  UTF16_BOM_ERROR,
} from '../../app/utils/delimited-text.ts';

describe('delimited-text', () => {
  it('detects comma, tab, and semicolon delimiters with tie-breaker , > tab > ;', () => {
    expect(detectDelimiter('a,b,c\n')).toBe(',');
    expect(detectDelimiter('a\tb\tc\n')).toBe('\t');
    expect(detectDelimiter('a;b;c\n')).toBe(';');
    expect(detectDelimiter('a,b;b\n')).toBe(',');
    expect(detectDelimiter('a\tb,b\n')).toBe(',');
    expect(detectDelimiter('\n\nname,value\n')).toBe(',');
  });

  it('ignores delimiters inside quoted fields when detecting', () => {
    expect(detectDelimiter('"a,b",c\n')).toBe(',');
    expect(detectDelimiter('"a\tb",c\n')).toBe(',');
  });

  it('parses rows with 1-based line numbers including quoted multiline cells', () => {
    const rows = parseDelimitedRows('name,note\n"Line1\nLine2",ok\n', ',');

    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ line: 1, cells: ['name', 'note'] });
    expect(rows[1]).toEqual({ line: 2, cells: ['Line1\nLine2', 'ok'] });
  });

  it('handles escaped quotes and CRLF', () => {
    const rows = parseDelimitedRows('a,"b""c"\r\nd,e\r\n', ',');

    expect(rows).toEqual([
      { line: 1, cells: ['a', 'b"c'] },
      { line: 2, cells: ['d', 'e'] },
    ]);
  });

  it('increments line numbers once for CRLF inside quoted multiline cells', () => {
    const rows = parseDelimitedRows('h,v\r\n"a\r\nb",next\r\nlast,y\r\n', ',');

    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({ line: 1, cells: ['h', 'v'] });
    expect(rows[1]?.line).toBe(2);
    expect(rows[1]?.cells[0]).toBe('a\r\nb');
    expect(rows[2]?.line).toBe(4);
  });

  it('rejects UTF-16 text markers after load_text_file decoding', () => {
    expect(() => prepareDelimitedText('\uFFFEfoo')).toThrow(UTF16_BOM_ERROR);
    expect(() => prepareDelimitedText('a\u0000b')).toThrow(UTF16_BOM_ERROR);
  });

  it('rejects UTF-16 BOM files', () => {
    expect(() => assertNotUtf16Bom(new Uint8Array([0xfe, 0xff, 0x00, 0x61]))).toThrow(UTF16_BOM_ERROR);
    expect(() => assertNotUtf16Bom(new Uint8Array([0xff, 0xfe, 0x61, 0x00]))).toThrow(UTF16_BOM_ERROR);
    expect(() => decodeUtf8DelimitedText(new Uint8Array([0xff, 0xfe]))).toThrow(UTF16_BOM_ERROR);
  });

  it('formats import report plain text', () => {
    const text = formatImportReportText({
      imported: 2,
      skipped: 1,
      issues: [{ line: 3, column: 'tx_mhz', reason: 'Invalid transmit frequency' }],
    });

    expect(text).toContain('Imported: 2');
    expect(text).toContain('Skipped: 1');
    expect(text).toContain('3 | tx_mhz | Invalid transmit frequency');
  });
});
