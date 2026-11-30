export interface ParseVectorResult {
  valid: boolean;
  values: number[];
  error: string | null;
}

export interface ParseMatrixResult {
  valid: boolean;
  rows: number;
  cols: number;
  values: number[];
  error: string | null;
}

export interface CsvPreviewResult {
  valid: boolean;
  headers: string[];
  rowCount: number;
  columnCount: number;
  rows: string[][];
  error: string | null;
}

export interface CsvColumnExtractResult {
  valid: boolean;
  values: number[];
  skippedBlankRows: number;
  error: string | null;
}

export const MAX_CSV_BYTES = 25 * 1024 * 1024;
export const MAX_CSV_ROWS = 100000;
export const MAX_VECTOR_LEN = 10000;
export const MAX_MATRIX_DIM = 128;

export function parseStrictFiniteNumber(token: string): { ok: boolean; value: number; reason?: string } {
  const trimmed = token.trim();
  if (trimmed.length === 0) {
    return { ok: false, value: NaN, reason: 'empty value' };
  }
  const lower = trimmed.toLowerCase();
  if (lower === 'nan' || lower === '+nan' || lower === '-nan') {
    return { ok: false, value: NaN, reason: 'NaN is rejected' };
  }
  if (lower === 'inf' || lower === '+inf' || lower === '-inf' || lower === 'infinity' || lower === '+infinity' || lower === '-infinity') {
    return { ok: false, value: NaN, reason: 'Infinity is rejected' };
  }
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    return { ok: false, value: NaN, reason: `"${trimmed}" is not a valid finite decimal number` };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { ok: false, value: NaN, reason: `"${trimmed}" overflows IEEE 754 binary64` };
  }
  return { ok: true, value: num };
}

export function parseVectorText(text: string): ParseVectorResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { valid: false, values: [], error: 'Vector input is empty. At least 1 finite value is required.' };
  }
  const tokens = trimmed.split(/[\s,;]+/).filter((t) => t.length > 0);
  if (tokens.length === 0) {
    return { valid: false, values: [], error: 'Vector input is empty. At least 1 finite value is required.' };
  }
  if (tokens.length > MAX_VECTOR_LEN) {
    return {
      valid: false,
      values: [],
      error: `Vector has ${tokens.length} elements, exceeding the maximum of ${MAX_VECTOR_LEN}.`,
    };
  }
  const values: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const parsed = parseStrictFiniteNumber(tokens[i]!);
    if (!parsed.ok) {
      return {
        valid: false,
        values: [],
        error: `Invalid entry at element ${i + 1}: ${parsed.reason}.`,
      };
    }
    values.push(parsed.value);
  }
  return { valid: true, values, error: null };
}

export function parseMatrixText(text: string): ParseMatrixResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { valid: false, rows: 0, cols: 0, values: [], error: 'Matrix input is empty.' };
  }
  const rawLines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (rawLines.length === 0) {
    return { valid: false, rows: 0, cols: 0, values: [], error: 'Matrix input is empty.' };
  }
  if (rawLines.length > MAX_MATRIX_DIM) {
    return {
      valid: false,
      rows: 0,
      cols: 0,
      values: [],
      error: `Matrix has ${rawLines.length} rows, exceeding the maximum of ${MAX_MATRIX_DIM}.`,
    };
  }

  const values: number[] = [];
  let expectedCols = -1;

  for (let r = 0; r < rawLines.length; r++) {
    const line = rawLines[r]!;
    const cells = line.includes(',')
      ? line.split(',').map((c) => c.trim())
      : line.split(/[\s;]+/).filter((c) => c.length > 0);

    if (cells.length === 0 || (cells.length === 1 && cells[0] === '')) {
      return { valid: false, rows: 0, cols: 0, values: [], error: `Row ${r + 1} is empty.` };
    }
    if (expectedCols === -1) {
      expectedCols = cells.length;
      if (expectedCols > MAX_MATRIX_DIM) {
        return {
          valid: false,
          rows: 0,
          cols: 0,
          values: [],
          error: `Matrix has ${expectedCols} columns, exceeding the maximum of ${MAX_MATRIX_DIM}.`,
        };
      }
    } else if (cells.length !== expectedCols) {
      return {
        valid: false,
        rows: 0,
        cols: 0,
        values: [],
        error: `Ragged matrix rejected: row ${r + 1} has ${cells.length} columns, expected ${expectedCols}.`,
      };
    }

    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c]!;
      const parsed = parseStrictFiniteNumber(cell);
      if (!parsed.ok) {
        return {
          valid: false,
          rows: 0,
          cols: 0,
          values: [],
          error: `Invalid value at row ${r + 1}, column ${c + 1}: ${parsed.reason}.`,
        };
      }
      values.push(parsed.value);
    }
  }

  return {
    valid: true,
    rows: rawLines.length,
    cols: expectedCols,
    values,
    error: null,
  };
}

/**
 * RFC 4180-style CSV parser with explicit malformed quote reporting (row & column).
 */
export function parseCsvContent(
  text: string,
  hasHeader: boolean,
  byteLength?: number
): CsvPreviewResult {
  const actualBytes = byteLength ?? new Blob([text]).size;
  if (actualBytes > MAX_CSV_BYTES) {
    return {
      valid: false,
      headers: [],
      rowCount: 0,
      columnCount: 0,
      rows: [],
      error: `CSV size (${(actualBytes / (1024 * 1024)).toFixed(2)} MB) exceeds the 25 MB limit.`,
    };
  }

  const normalized = text.replace(/^\uFEFF/, '');
  if (normalized.trim().length === 0) {
    return {
      valid: false,
      headers: [],
      rowCount: 0,
      columnCount: 0,
      rows: [],
      error: 'CSV input is empty.',
    };
  }

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let fieldStart = true;
  let rowNum = 1;
  let colNum = 1;
  let quoteStartRow = 1;
  let quoteStartCol = 1;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i]!;
    if (inQuotes) {
      if (ch === '"') {
        const next = normalized[i + 1];
        if (next === '"') {
          currentField += '"';
          i++;
          colNum += 2;
        } else {
          inQuotes = false;
          colNum++;
          // Next non-CR/LF character must be comma or end of line/EOF
          const after = normalized[i + 1];
          if (after !== undefined && after !== ',' && after !== '\n' && after !== '\r') {
            return {
              valid: false,
              headers: [],
              rowCount: 0,
              columnCount: 0,
              rows: [],
              error: `Malformed CSV quoting at row ${rowNum}, column ${colNum}: unexpected character "${after}" after closing quote.`,
            };
          }
        }
      } else {
        if (ch === '\n') {
          rowNum++;
          colNum = 1;
        } else {
          colNum++;
        }
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        if (!fieldStart) {
          return {
            valid: false,
            headers: [],
            rowCount: 0,
            columnCount: 0,
            rows: [],
            error: `Malformed CSV quoting at row ${rowNum}, column ${colNum}: unescaped quote inside unquoted field.`,
          };
        }
        inQuotes = true;
        fieldStart = false;
        quoteStartRow = rowNum;
        quoteStartCol = colNum;
        colNum++;
      } else if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
        fieldStart = true;
        colNum++;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && normalized[i + 1] === '\n') {
          i++;
        }
        currentRow.push(currentField);
        rows.push(currentRow);
        if (rows.length > MAX_CSV_ROWS + (hasHeader ? 1 : 0)) {
          return {
            valid: false,
            headers: [],
            rowCount: 0,
            columnCount: 0,
            rows: [],
            error: `CSV exceeds the maximum limit of ${MAX_CSV_ROWS.toLocaleString()} data rows.`,
          };
        }
        currentRow = [];
        currentField = '';
        fieldStart = true;
        rowNum++;
        colNum = 1;
      } else {
        currentField += ch;
        fieldStart = false;
        colNum++;
      }
    }
  }

  if (inQuotes) {
    return {
      valid: false,
      headers: [],
      rowCount: 0,
      columnCount: 0,
      rows: [],
      error: `Malformed CSV quoting: unclosed quote opened at row ${quoteStartRow}, column ${quoteStartCol}.`,
    };
  }

  if (!fieldStart || currentRow.length > 0 || currentField.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Strip trailing completely empty line if present
  while (rows.length > 0) {
    const last = rows[rows.length - 1]!;
    if (last.length === 1 && last[0] === '') {
      rows.pop();
    } else {
      break;
    }
  }

  if (rows.length === 0) {
    return { valid: false, headers: [], rowCount: 0, columnCount: 0, rows: [], error: 'CSV contains no rows.' };
  }

  const maxCols = rows.reduce((acc, r) => Math.max(acc, r.length), 0);
  const headers = hasHeader
    ? Array.from({ length: maxCols }, (_, idx) => rows[0]![idx]?.trim() || `Column ${idx + 1}`)
    : Array.from({ length: maxCols }, (_, idx) => `Column ${idx + 1}`);

  const dataRows = hasHeader ? rows.slice(1) : rows;
  if (dataRows.length === 0) {
    return {
      valid: false,
      headers,
      rowCount: 0,
      columnCount: maxCols,
      rows: [],
      error: 'CSV header is present, but there are no data rows.',
    };
  }
  if (dataRows.length > MAX_CSV_ROWS) {
    return {
      valid: false,
      headers,
      rowCount: dataRows.length,
      columnCount: maxCols,
      rows: [],
      error: `CSV has ${dataRows.length.toLocaleString()} data rows, exceeding the maximum of ${MAX_CSV_ROWS.toLocaleString()}.`,
    };
  }

  return {
    valid: true,
    headers,
    rowCount: dataRows.length,
    columnCount: maxCols,
    rows: dataRows,
    error: null,
  };
}

export function extractCsvNumericColumn(
  preview: CsvPreviewResult,
  columnIndex: number,
  skipBlankRows: boolean,
  hasHeader: boolean
): CsvColumnExtractResult {
  if (!preview.valid) {
    return { valid: false, values: [], skippedBlankRows: 0, error: preview.error ?? 'Invalid CSV.' };
  }
  if (columnIndex < 0 || columnIndex >= preview.columnCount) {
    return { valid: false, values: [], skippedBlankRows: 0, error: 'Selected column is out of bounds.' };
  }

  const values: number[] = [];
  let skippedBlankRows = 0;

  for (let i = 0; i < preview.rows.length; i++) {
    const fileRowNum = i + (hasHeader ? 2 : 1);
    const row = preview.rows[i]!;
    const rawCell = (row[columnIndex] ?? '').trim();

    if (rawCell.length === 0) {
      if (skipBlankRows) {
        skippedBlankRows++;
        continue;
      }
      return {
        valid: false,
        values: [],
        skippedBlankRows,
        error: `Empty cell at row ${fileRowNum}, column ${columnIndex + 1}. Enable "Skip blank rows" or supply a finite number.`,
      };
    }

    const parsed = parseStrictFiniteNumber(rawCell);
    if (!parsed.ok) {
      return {
        valid: false,
        values: [],
        skippedBlankRows,
        error: `Invalid numeric cell at row ${fileRowNum}, column ${columnIndex + 1}: ${parsed.reason}.`,
      };
    }
    values.push(parsed.value);
  }

  if (values.length === 0) {
    return {
      valid: false,
      values: [],
      skippedBlankRows,
      error: 'No finite numeric values remained after blank-row filtering.',
    };
  }
  if (values.length > MAX_CSV_ROWS) {
    return {
      valid: false,
      values: [],
      skippedBlankRows,
      error: `Dataset exceeds maximum of ${MAX_CSV_ROWS.toLocaleString()} values.`,
    };
  }

  return { valid: true, values, skippedBlankRows, error: null };
}
