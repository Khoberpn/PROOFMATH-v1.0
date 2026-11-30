import { describe, expect, it } from 'vitest';
import {
  extractCsvNumericColumn,
  parseCsvContent,
  parseMatrixText,
  parseVectorText,
} from '../../src/schemas/csvParser';

describe('CSV & Numeric Input Parsers', () => {
  it('parses quoted CSV fields and extracts numeric column with header', () => {
    const csv = 'label,measurement\n"alpha, ""1""",2.5\n"beta",4.5\n';
    const preview = parseCsvContent(csv, true);
    expect(preview.valid).toBe(true);
    expect(preview.headers).toEqual(['label', 'measurement']);
    expect(preview.rowCount).toBe(2);

    const extracted = extractCsvNumericColumn(preview, 1, false, true);
    expect(extracted.valid).toBe(true);
    expect(extracted.values).toEqual([2.5, 4.5]);
    expect(extracted.skippedBlankRows).toBe(0);
  });

  it('rejects blank cells by default and tracks skipped count when enabled', () => {
    const csv = 'val\n2\n\n8\n';
    const preview = parseCsvContent(csv, true);
    expect(preview.valid).toBe(true);

    const strict = extractCsvNumericColumn(preview, 0, false, true);
    expect(strict.valid).toBe(false);
    expect(strict.error).toContain('row 3');

    const skip = extractCsvNumericColumn(preview, 0, true, true);
    expect(skip.valid).toBe(true);
    expect(skip.values).toEqual([2, 8]);
    expect(skip.skippedBlankRows).toBe(1);
  });

  it('rejects malformed CSV quotes with row and column', () => {
    const csv = 'a,b\n"unclosed,2\n';
    const preview = parseCsvContent(csv, true);
    expect(preview.valid).toBe(false);
    expect(preview.error).toContain('row 2');
  });

  it('rejects ragged matrix rows and identifies first inconsistent row', () => {
    const res = parseMatrixText('1, 2, 3\n4, 5\n7, 8, 9');
    expect(res.valid).toBe(false);
    expect(res.error).toContain('row 2');
  });

  it('rejects NaN and Infinity in vectors and matrices', () => {
    const vNan = parseVectorText('1, NaN, 3');
    expect(vNan.valid).toBe(false);
    expect(vNan.error).toContain('NaN');

    const mInf = parseMatrixText('1, 2\n3, Infinity');
    expect(mInf.valid).toBe(false);
    expect(mInf.error).toContain('row 2, column 2');
  });
});
