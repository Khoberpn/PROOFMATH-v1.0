import { useState } from 'react';
import { MAX_MATRIX_DIM, ParseMatrixResult, parseMatrixText } from '../../schemas/csvParser';

interface MatrixGridEditorProps {
  idPrefix: string;
  label: string;
  textValue: string;
  onChangeText: (next: string) => void;
  parsed: ParseMatrixResult;
  forceSquare?: boolean;
}

function splitRawRows(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [['0']];
  return lines.map((line) =>
    line.includes(',')
      ? line.split(',').map((c) => c.trim())
      : line.trim().split(/[\s;]+/)
  );
}

export function MatrixGridEditor({
  idPrefix,
  label,
  textValue,
  onChangeText,
  parsed,
  forceSquare = false,
}: MatrixGridEditorProps) {
  const [mode, setMode] = useState<'paste' | 'grid'>('grid');

  const rawRows = splitRawRows(textValue);
  const rawRowCount = rawRows.length;
  const rawColCount = rawRows.reduce((m, r) => Math.max(m, r.length), 1);
  const canRenderGrid = rawRowCount <= 24 && rawColCount <= 24;

  const handleDimensionChange = (nextRows: number, nextCols: number) => {
    const rCount = Math.max(1, Math.min(MAX_MATRIX_DIM, nextRows));
    const cCount = Math.max(1, Math.min(MAX_MATRIX_DIM, forceSquare ? rCount : nextCols));
    const lines: string[] = [];
    for (let r = 0; r < rCount; r++) {
      const rowCells: string[] = [];
      for (let c = 0; c < cCount; c++) {
        const existing = rawRows[r]?.[c];
        if (existing !== undefined && existing !== '') {
          rowCells.push(existing);
        } else {
          rowCells.push(r === c ? '1' : '0');
        }
      }
      lines.push(rowCells.join(', '));
    }
    onChangeText(lines.join('\n'));
  };

  const handleCellChange = (rowIdx: number, colIdx: number, rawCell: string) => {
    const nextRows = rawRows.map((r) => [...r]);
    while (nextRows.length <= rowIdx) {
      nextRows.push(Array.from({ length: rawColCount }, () => '0'));
    }
    const targetRow = nextRows[rowIdx]!;
    while (targetRow.length <= colIdx) {
      targetRow.push('0');
    }
    targetRow[colIdx] = rawCell;
    onChangeText(nextRows.map((row) => row.join(', ')).join('\n'));
  };

  return (
    <div className="field">
      <div className="field-label">
        <label htmlFor={`${idPrefix}-textarea`}>{label}</label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="muted mono small">
            {parsed.valid ? `${parsed.rows} × ${parsed.cols}` : `${rawRowCount} × ${rawColCount} (invalid)`}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setMode(mode === 'grid' ? 'paste' : 'grid')}
          >
            {mode === 'grid' ? 'CSV / Paste' : 'Grid Editor'}
          </button>
        </div>
      </div>

      {mode === 'grid' && canRenderGrid ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor={`${idPrefix}-rows`} className="small muted">
              {forceSquare ? 'Dimension n:' : 'Rows:'}
            </label>
            <input
              id={`${idPrefix}-rows`}
              type="number"
              min={1}
              max={24}
              value={rawRowCount}
              onChange={(e) => handleDimensionChange(Number(e.target.value) || 1, rawColCount)}
              className="input mono"
              style={{ width: '74px', padding: '4px 8px' }}
            />
            {!forceSquare && (
              <>
                <label htmlFor={`${idPrefix}-cols`} className="small muted">
                  Cols:
                </label>
                <input
                  id={`${idPrefix}-cols`}
                  type="number"
                  min={1}
                  max={24}
                  value={rawColCount}
                  onChange={(e) => handleDimensionChange(rawRowCount, Number(e.target.value) || 1)}
                  className="input mono"
                  style={{ width: '74px', padding: '4px 8px' }}
                />
              </>
            )}
          </div>

          <div className="matrix-grid-wrap">
            <table className="matrix-grid-table" aria-label={label}>
              <tbody>
                {rawRows.map((rowArr, r) => (
                  <tr key={r}>
                    {Array.from({ length: rawColCount }, (_, c) => (
                      <td key={c}>
                        <input
                          type="text"
                          aria-label={`${label} row ${r + 1} column ${c + 1}`}
                          className="matrix-cell-input"
                          value={rowArr[c] ?? ''}
                          onChange={(e) => handleCellChange(r, c, e.target.value)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {mode === 'grid' && !canRenderGrid && (
            <p className="muted small" style={{ margin: 0 }}>
              Matrices larger than 24×24 use CSV/text paste mode for fast editing (up to 128×128).
            </p>
          )}
          <textarea
            id={`${idPrefix}-textarea`}
            rows={5}
            className={`textarea ${!parsed.valid ? 'input-error' : ''}`}
            value={textValue}
            onChange={(e) => onChangeText(e.target.value)}
            placeholder="Enter comma- or space-separated rows, one row per line"
          />
        </>
      )}

      {!parsed.valid && parsed.error && (
        <div className="error-banner" role="alert">
          <span>{parsed.error}</span>
        </div>
      )}
    </div>
  );
}

export { parseMatrixText };
