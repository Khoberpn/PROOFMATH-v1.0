import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Play,
  RotateCcw,
  Save,
  Square,
} from 'lucide-react';
import {
  DEFAULT_LINEAR_TOLERANCES,
  DisplaySettings,
  EngineInfo,
  Experiment,
  LinearTolerances,
  NormalizedInput,
  OPERATIONS_CATALOG,
  OperationId,
  RunParameters,
  RunRecord,
} from '../../schemas/types';
import { EDUCATIONAL_EXAMPLES } from '../../schemas/examples';
import {
  CsvPreviewResult,
  MAX_CSV_BYTES,
  extractCsvNumericColumn,
  parseCsvContent,
  parseMatrixText,
  parseStrictFiniteNumber,
  parseVectorText,
} from '../../schemas/csvParser';
import { exportResultToCsv, formatNumber } from '../../schemas/runRecord';
import { isWebCryptoAvailable } from '../../schemas/jcs';
import { StatusBadge } from '../../components/StatusBadge';
import { MathPlot } from '../../components/MathPlot';
import { downloadTextFile, sanitizeFilename } from '../../components/download';
import { MatrixGridEditor } from './MatrixGridEditor';

const OPERATION_FORMULAS: Record<OperationId, { formula: string; plainHelp: string }> = {
  'vector.add': {
    formula: 'C[i] = A[i] + B[i]',
    plainHelp: 'Adds each matching component of Vector A and Vector B. Both vectors must have the same length.',
  },
  'vector.subtract': {
    formula: 'C[i] = A[i] - B[i]',
    plainHelp: 'Subtracts each component of Vector B from Vector A. Both vectors must have the same length.',
  },
  'vector.dot': {
    formula: 'A · B = Σ A[i] × B[i]',
    plainHelp: 'Multiplies matching components and sums them using Neumaier compensated accumulation for accuracy.',
  },
  'vector.norm': {
    formula: '||A||₂ = √(Σ A[i]²)',
    plainHelp: 'Computes the Euclidean length (magnitude) of Vector A using overflow-safe scaled summation.',
  },
  'matrix.add': {
    formula: 'C[r,c] = A[r,c] + B[r,c]',
    plainHelp: 'Adds two matrices entry by entry. Matrix A and Matrix B must have identical rows and columns.',
  },
  'matrix.subtract': {
    formula: 'C[r,c] = A[r,c] - B[r,c]',
    plainHelp: 'Subtracts Matrix B from Matrix A entry by entry. Both matrices must have identical dimensions.',
  },
  'matrix.multiply': {
    formula: 'C[i,j] = Σₖ A[i,k] × B[k,j]',
    plainHelp: 'Standard matrix product. Number of columns in Matrix A must equal number of rows in Matrix B.',
  },
  'matrix.transpose': {
    formula: 'Aᵀ[c,r] = A[r,c]',
    plainHelp: 'Flips rows and columns of Matrix A so an m × n matrix becomes n × m.',
  },
  'linear.solve': {
    formula: 'Solve A x = b   →   Verify r = b - A x',
    plainHelp: 'Finds unknown vector x using Gaussian elimination with partial pivoting, then checks how closely Ax matches b.',
  },
  'stats.describe': {
    formula: 'μ, median, σ² (pop), s² (sample, n ≥ 2)',
    plainHelp: 'Computes summary statistics from numbers you paste or import from a CSV column.',
  },
};

export interface WorkbenchDraft {
  operationId: OperationId;
  runName: string;
  experimentId: string;
  label: string;
  unit: string;
  vectorAText: string;
  vectorBText: string;
  matrixAText: string;
  matrixBText: string;
  linearAText: string;
  linearBText: string;
  tolerancesText: {
    absPivotTol: string;
    relPivotTol: string;
    absResTol: string;
    relResTol: string;
  };
  statsMode: 'manual' | 'csv';
  statsManualText: string;
  csvHasHeader: boolean;
  csvSkipBlankRows: boolean;
  csvSelectedColumn: number;
  csvFileName: string;
  csvRawText: string;
}

export function createInitialDraft(
  operationId: OperationId,
  defaultTolerances: LinearTolerances,
  defaultCsvHasHeader: boolean
): WorkbenchDraft {
  return {
    operationId,
    runName: '',
    experimentId: '',
    label: '',
    unit: '',
    vectorAText: '1, 2, 3',
    vectorBText: '4, 5, 6',
    matrixAText: '1, 2\n3, 4',
    matrixBText: '5, 6\n7, 8',
    linearAText: '2, 1\n1, 3',
    linearBText: '5, 6',
    tolerancesText: {
      absPivotTol: String(defaultTolerances.absPivotTol),
      relPivotTol: String(defaultTolerances.relPivotTol),
      absResTol: String(defaultTolerances.absResTol),
      relResTol: String(defaultTolerances.relResTol),
    },
    statsMode: 'manual',
    statsManualText: '2, 4, 4, 4, 5, 5, 7, 9',
    csvHasHeader: defaultCsvHasHeader,
    csvSkipBlankRows: false,
    csvSelectedColumn: 0,
    csvFileName: '',
    csvRawText: '',
  };
}

export function draftFromRunRecord(
  rec: RunRecord,
  defaultTolerances: LinearTolerances,
  defaultCsvHasHeader: boolean
): WorkbenchDraft {
  const base = createInitialDraft(rec.run.operationId, defaultTolerances, defaultCsvHasHeader);
  base.runName = rec.run.name;
  base.experimentId = rec.run.experimentId ?? '';
  base.label = rec.run.label ?? '';
  base.unit = rec.run.unit ?? '';

  const inp = rec.input;
  if (inp.kind === 'vector-pair') {
    base.vectorAText = inp.a.join(', ');
    base.vectorBText = inp.b.join(', ');
  } else if (inp.kind === 'vector-single') {
    base.vectorAText = inp.a.join(', ');
  } else if (inp.kind === 'matrix-pair') {
    base.matrixAText = formatFlatMatrix(inp.a, inp.aRows, inp.aCols);
    base.matrixBText = formatFlatMatrix(inp.b, inp.bRows, inp.bCols);
  } else if (inp.kind === 'matrix-single') {
    base.matrixAText = formatFlatMatrix(inp.a, inp.rows, inp.cols);
  } else if (inp.kind === 'linear-system') {
    base.linearAText = formatFlatMatrix(inp.a, inp.n, inp.n);
    base.linearBText = inp.b.join(', ');
    if (rec.parameters.tolerances) {
      base.tolerancesText = {
        absPivotTol: String(rec.parameters.tolerances.absPivotTol),
        relPivotTol: String(rec.parameters.tolerances.relPivotTol),
        absResTol: String(rec.parameters.tolerances.absResTol),
        relResTol: String(rec.parameters.tolerances.relResTol),
      };
    }
  } else if (inp.kind === 'statistics') {
    base.statsMode = 'manual';
    base.statsManualText = inp.values.join(', ');
  }
  return base;
}

function formatFlatMatrix(values: number[], rows: number, cols: number): string {
  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    lines.push(values.slice(r * cols, (r + 1) * cols).join(', '));
  }
  return lines.join('\n');
}

interface WorkbenchScreenProps {
  draft: WorkbenchDraft;
  onChangeDraft: (next: WorkbenchDraft) => void;
  activeRun: RunRecord | null;
  engineInfo: EngineInfo;
  isRunning: boolean;
  workerError: string | null;
  experiments: Experiment[];
  settings: DisplaySettings;
  onUpdateSettings: (next: DisplaySettings) => void;
  onExecute: (payload: {
    operationId: OperationId;
    runName: string;
    experimentId?: string;
    label?: string;
    unit?: string;
    input: NormalizedInput;
    parameters: RunParameters;
  }) => Promise<void>;
  onCancelRun: () => void;
  onUpdateRunNote: (runId: string, note: string, name: string) => Promise<void>;
}

export function WorkbenchScreen({
  draft,
  onChangeDraft,
  activeRun,
  engineInfo,
  isRunning,
  workerError,
  experiments,
  settings,
  onUpdateSettings,
  onExecute,
  onCancelRun,
  onUpdateRunNote,
}: WorkbenchScreenProps) {
  const [resultTab, setResultTab] = useState<'result' | 'method' | 'verification' | 'raw'>('result');
  const [copied, setCopied] = useState(false);
  const [csvFileError, setCsvFileError] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState(activeRun?.run.note ?? '');
  const [nameEditDraft, setNameEditDraft] = useState(activeRun?.run.name ?? '');
  const [noteSavedMsg, setNoteSavedMsg] = useState(false);
  const [showTolerances, setShowTolerances] = useState(false);

  useEffect(() => {
    setNoteDraft(activeRun?.run.note ?? '');
    setNameEditDraft(activeRun?.run.name ?? '');
    setNoteSavedMsg(false);
  }, [activeRun?.run.id, activeRun?.run.note, activeRun?.run.name]);

  const opMeta = OPERATIONS_CATALOG[draft.operationId];
  const webCryptoOk = isWebCryptoAvailable();
  const examplesForOp = useMemo(
    () => EDUCATIONAL_EXAMPLES.filter((e) => e.operationId === draft.operationId),
    [draft.operationId]
  );

  // Parsed & validated input state
  const parsedVecA = useMemo(() => parseVectorText(draft.vectorAText), [draft.vectorAText]);
  const parsedVecB = useMemo(() => parseVectorText(draft.vectorBText), [draft.vectorBText]);
  const parsedMatA = useMemo(() => parseMatrixText(draft.matrixAText), [draft.matrixAText]);
  const parsedMatB = useMemo(() => parseMatrixText(draft.matrixBText), [draft.matrixBText]);
  const parsedLinA = useMemo(() => parseMatrixText(draft.linearAText), [draft.linearAText]);
  const parsedLinB = useMemo(() => parseVectorText(draft.linearBText), [draft.linearBText]);
  const parsedStatsManual = useMemo(() => parseVectorText(draft.statsManualText), [draft.statsManualText]);

  const csvPreview: CsvPreviewResult | null = useMemo(() => {
    if (draft.statsMode !== 'csv' || !draft.csvRawText) return null;
    return parseCsvContent(draft.csvRawText, draft.csvHasHeader);
  }, [draft.statsMode, draft.csvRawText, draft.csvHasHeader]);

  const csvExtracted = useMemo(() => {
    if (!csvPreview) return null;
    return extractCsvNumericColumn(
      csvPreview,
      draft.csvSelectedColumn,
      draft.csvSkipBlankRows,
      draft.csvHasHeader
    );
  }, [csvPreview, draft.csvSelectedColumn, draft.csvSkipBlankRows, draft.csvHasHeader]);

  const parsedTolerances = useMemo(() => {
    const fields: Array<[keyof LinearTolerances, string, string]> = [
      ['absPivotTol', draft.tolerancesText.absPivotTol, 'Absolute pivot tolerance'],
      ['relPivotTol', draft.tolerancesText.relPivotTol, 'Relative pivot threshold'],
      ['absResTol', draft.tolerancesText.absResTol, 'Absolute residual tolerance'],
      ['relResTol', draft.tolerancesText.relResTol, 'Relative residual tolerance'],
    ];
    const parsed: Partial<LinearTolerances> = {};
    for (const [key, raw, label] of fields) {
      const res = parseStrictFiniteNumber(raw);
      if (!res.ok) {
        return { valid: false as const, error: `${label}: ${res.reason}.`, value: null };
      }
      if (res.value < 0) {
        return { valid: false as const, error: `${label} must be >= 0.`, value: null };
      }
      parsed[key] = res.value;
    }
    return { valid: true as const, error: null, value: parsed as LinearTolerances };
  }, [draft.tolerancesText]);

  const validation = useMemo((): {
    valid: boolean;
    error: string | null;
    input: NormalizedInput | null;
    parameters: RunParameters;
  } => {
    const op = draft.operationId;
    if (op === 'vector.add' || op === 'vector.subtract' || op === 'vector.dot') {
      if (!parsedVecA.valid) return { valid: false, error: `Vector A: ${parsedVecA.error}`, input: null, parameters: {} };
      if (!parsedVecB.valid) return { valid: false, error: `Vector B: ${parsedVecB.error}`, input: null, parameters: {} };
      if (parsedVecA.values.length !== parsedVecB.values.length) {
        return {
          valid: false,
          error: `Unequal vector lengths: Vector A has ${parsedVecA.values.length} elements, Vector B has ${parsedVecB.values.length} elements.`,
          input: null,
          parameters: {},
        };
      }
      return {
        valid: true,
        error: null,
        input: { kind: 'vector-pair', a: parsedVecA.values, b: parsedVecB.values },
        parameters: {},
      };
    }

    if (op === 'vector.norm') {
      if (!parsedVecA.valid) return { valid: false, error: `Vector A: ${parsedVecA.error}`, input: null, parameters: {} };
      return {
        valid: true,
        error: null,
        input: { kind: 'vector-single', a: parsedVecA.values },
        parameters: {},
      };
    }

    if (op === 'matrix.add' || op === 'matrix.subtract' || op === 'matrix.multiply') {
      if (!parsedMatA.valid) return { valid: false, error: `Matrix A: ${parsedMatA.error}`, input: null, parameters: {} };
      if (!parsedMatB.valid) return { valid: false, error: `Matrix B: ${parsedMatB.error}`, input: null, parameters: {} };
      if (op === 'matrix.multiply') {
        if (parsedMatA.cols !== parsedMatB.rows) {
          return {
            valid: false,
            error: `Incompatible multiplication dimensions: Matrix A has ${parsedMatA.cols} columns, Matrix B has ${parsedMatB.rows} rows.`,
            input: null,
            parameters: {},
          };
        }
      } else if (parsedMatA.rows !== parsedMatB.rows || parsedMatA.cols !== parsedMatB.cols) {
        return {
          valid: false,
          error: `Matrix dimensions must match: Matrix A is ${parsedMatA.rows}×${parsedMatA.cols}, Matrix B is ${parsedMatB.rows}×${parsedMatB.cols}.`,
          input: null,
          parameters: {},
        };
      }
      return {
        valid: true,
        error: null,
        input: {
          kind: 'matrix-pair',
          aRows: parsedMatA.rows,
          aCols: parsedMatA.cols,
          a: parsedMatA.values,
          bRows: parsedMatB.rows,
          bCols: parsedMatB.cols,
          b: parsedMatB.values,
        },
        parameters: {},
      };
    }

    if (op === 'matrix.transpose') {
      if (!parsedMatA.valid) return { valid: false, error: `Matrix A: ${parsedMatA.error}`, input: null, parameters: {} };
      return {
        valid: true,
        error: null,
        input: {
          kind: 'matrix-single',
          rows: parsedMatA.rows,
          cols: parsedMatA.cols,
          a: parsedMatA.values,
        },
        parameters: {},
      };
    }

    if (op === 'linear.solve') {
      if (!parsedLinA.valid) return { valid: false, error: `Matrix A: ${parsedLinA.error}`, input: null, parameters: {} };
      if (parsedLinA.rows !== parsedLinA.cols) {
        return {
          valid: false,
          error: `Linear system requires square matrix A; received ${parsedLinA.rows}×${parsedLinA.cols}.`,
          input: null,
          parameters: {},
        };
      }
      if (!parsedLinB.valid) return { valid: false, error: `Vector b: ${parsedLinB.error}`, input: null, parameters: {} };
      if (parsedLinB.values.length !== parsedLinA.rows) {
        return {
          valid: false,
          error: `Vector b length (${parsedLinB.values.length}) must equal matrix A dimension (${parsedLinA.rows}).`,
          input: null,
          parameters: {},
        };
      }
      if (!parsedTolerances.valid || !parsedTolerances.value) {
        return {
          valid: false,
          error: parsedTolerances.error ?? 'Invalid numerical tolerances.',
          input: null,
          parameters: {},
        };
      }
      return {
        valid: true,
        error: null,
        input: {
          kind: 'linear-system',
          n: parsedLinA.rows,
          a: parsedLinA.values,
          b: parsedLinB.values,
        },
        parameters: { tolerances: parsedTolerances.value },
      };
    }

    // stats.describe
    if (draft.statsMode === 'manual') {
      if (!parsedStatsManual.valid) {
        return { valid: false, error: parsedStatsManual.error, input: null, parameters: {} };
      }
      return {
        valid: true,
        error: null,
        input: {
          kind: 'statistics',
          values: parsedStatsManual.values,
          source: { mode: 'manual' },
        },
        parameters: {},
      };
    } else {
      if (csvFileError) {
        return { valid: false, error: csvFileError, input: null, parameters: {} };
      }
      if (!draft.csvRawText) {
        return { valid: false, error: 'Select or paste a CSV file to compute statistics.', input: null, parameters: {} };
      }
      if (!csvPreview || !csvPreview.valid) {
        return { valid: false, error: csvPreview?.error ?? 'CSV parsing failed.', input: null, parameters: {} };
      }
      if (!csvExtracted || !csvExtracted.valid) {
        return { valid: false, error: csvExtracted?.error ?? 'Selected CSV column is invalid.', input: null, parameters: {} };
      }
      return {
        valid: true,
        error: null,
        input: {
          kind: 'statistics',
          values: csvExtracted.values,
          source: {
            mode: 'csv',
            fileName: draft.csvFileName || 'pasted.csv',
            columnName: csvPreview.headers[draft.csvSelectedColumn] ?? `Column ${draft.csvSelectedColumn + 1}`,
            hasHeader: draft.csvHasHeader,
            skippedBlankRows: csvExtracted.skippedBlankRows,
          },
        },
        parameters: {
          hasHeader: draft.csvHasHeader,
          skipBlankRows: draft.csvSkipBlankRows,
          selectedColumn: csvPreview.headers[draft.csvSelectedColumn],
        },
      };
    }
  }, [
    draft,
    parsedVecA,
    parsedVecB,
    parsedMatA,
    parsedMatB,
    parsedLinA,
    parsedLinB,
    parsedTolerances,
    parsedStatsManual,
    csvFileError,
    csvPreview,
    csvExtracted,
  ]);

  const handleLoadExample = (exampleId: string) => {
    const ex = EDUCATIONAL_EXAMPLES.find((item) => item.id === exampleId);
    if (!ex) return;
    onChangeDraft({
      ...draft,
      runName: ex.title,
      label: ex.label ?? '',
      unit: ex.unit ?? '',
      vectorAText: ex.vectorA ?? draft.vectorAText,
      vectorBText: ex.vectorB ?? draft.vectorBText,
      matrixAText: ex.matrixA ?? draft.matrixAText,
      matrixBText: ex.matrixB ?? draft.matrixBText,
      linearAText: ex.linearA ?? draft.linearAText,
      linearBText: ex.linearB ?? draft.linearBText,
      statsMode: 'manual',
      statsManualText: ex.statsText ?? draft.statsManualText,
    });
  };

  const handleCsvFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileError(null);
    if (file.size > MAX_CSV_BYTES) {
      setCsvFileError(
        `File "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(2)} MB, exceeding the 25 MB limit.`
      );
      return;
    }
    try {
      const text = await file.text();
      onChangeDraft({
        ...draft,
        statsMode: 'csv',
        csvFileName: file.name,
        csvRawText: text,
        csvSelectedColumn: 0,
      });
    } catch {
      setCsvFileError(`Unable to read "${file.name}".`);
    }
  };

  const handleRunClick = async () => {
    if (!validation.valid || !validation.input || !engineInfo.ready || isRunning) return;
    await onExecute({
      operationId: draft.operationId,
      runName: draft.runName || `${opMeta.shortLabel} Run`,
      experimentId: draft.experimentId || undefined,
      label: draft.label || undefined,
      unit: draft.unit || undefined,
      input: validation.input,
      parameters: validation.parameters,
    });
  };

  const handleCopyResult = async () => {
    if (!activeRun) return;
    const text = formatResultForCopy(activeRun, settings);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleExportRecord = () => {
    if (!activeRun || !webCryptoOk) return;
    const fname = `${sanitizeFilename(activeRun.run.name)}.proofmath.json`;
    downloadTextFile(fname, JSON.stringify(activeRun, null, 2), 'application/json');
  };

  const handleExportCsv = () => {
    if (!activeRun) return;
    const fname = `${sanitizeFilename(activeRun.run.name)}-result.csv`;
    downloadTextFile(fname, exportResultToCsv(activeRun), 'text/csv;charset=utf-8');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Top Workbench Control Bar */}
      <section className="panel" style={{ padding: '16px 20px' }}>
        <div className="workbench-toolbar">
          <div className="field" style={{ minWidth: '220px', flex: '1 1 220px' }}>
            <label htmlFor="wb-operation" className="field-label">
              Operation
            </label>
            <select
              id="wb-operation"
              className="select"
              value={draft.operationId}
              onChange={(e) =>
                onChangeDraft({
                  ...draft,
                  operationId: e.target.value as OperationId,
                })
              }
            >
              <optgroup label="Vector Operations">
                <option value="vector.add">Vector Addition (A + B)</option>
                <option value="vector.subtract">Vector Subtraction (A - B)</option>
                <option value="vector.dot">Dot Product (A · B)</option>
                <option value="vector.norm">Euclidean Norm (||A||₂)</option>
              </optgroup>
              <optgroup label="Matrix Operations">
                <option value="matrix.add">Matrix Addition (A + B)</option>
                <option value="matrix.subtract">Matrix Subtraction (A - B)</option>
                <option value="matrix.multiply">Matrix Multiplication (A × B)</option>
                <option value="matrix.transpose">Matrix Transpose (Aᵀ)</option>
              </optgroup>
              <optgroup label="Linear Systems">
                <option value="linear.solve">Linear System Solve (A x = b)</option>
              </optgroup>
              <optgroup label="Statistics">
                <option value="stats.describe">Descriptive Statistics</option>
              </optgroup>
            </select>
          </div>

          <div className="field" style={{ minWidth: '200px', flex: '1 1 200px' }}>
            <label htmlFor="wb-run-name" className="field-label">
              Run Name
            </label>
            <input
              id="wb-run-name"
              type="text"
              className="input"
              value={draft.runName}
              onChange={(e) => onChangeDraft({ ...draft, runName: e.target.value })}
              placeholder={`${opMeta.shortLabel} Run`}
            />
          </div>

          <div className="field" style={{ minWidth: '180px', flex: '0 1 210px' }}>
            <label htmlFor="wb-experiment" className="field-label">
              Experiment (optional)
            </label>
            <select
              id="wb-experiment"
              className="select"
              value={draft.experimentId}
              onChange={(e) => onChangeDraft({ ...draft, experimentId: e.target.value })}
            >
              <option value="">None</option>
              {experiments.map((exp) => (
                <option key={exp.id} value={exp.id}>
                  {exp.title}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ minWidth: '210px', flex: '0 1 240px' }}>
            <label htmlFor="wb-examples" className="field-label">
              Educational Examples (Static Fixtures)
            </label>
            <select
              id="wb-examples"
              className="select"
              value=""
              onChange={(e) => handleLoadExample(e.target.value)}
            >
              <option value="" disabled>
                Load teaching fixture...
              </option>
              {examplesForOp.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {isRunning ? (
              <button type="button" className="btn btn-danger" onClick={onCancelRun}>
                <Square size={14} aria-hidden="true" />
                <span>Cancel</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!validation.valid || !engineInfo.ready}
                onClick={handleRunClick}
              >
                <Play size={15} aria-hidden="true" />
                <span>Save &amp; Run</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {workerError && (
        <div className="error-banner" role="alert" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={16} aria-hidden="true" />
            <span>Worker error: {workerError}</span>
          </div>
          <button type="button" className="btn btn-sm" onClick={handleRunClick} disabled={!validation.valid}>
            Retry
          </button>
        </div>
      )}

      {/* 5:7 Workbench Split */}
      <div className="workbench-grid">
        {/* Left Input Panel */}
        <section className="panel workbench-panel" aria-label="Computation Inputs">
          <div className="panel-header" style={{ marginBottom: '12px' }}>
            <div>
              <h2 className="panel-title">Input &amp; Configuration</h2>
              <p className="muted small" style={{ margin: '4px 0 0 0' }}>
                {opMeta.description}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="math-formula-box">
              <div className="math-formula-expr">{OPERATION_FORMULAS[draft.operationId].formula}</div>
              <div className="muted small">{OPERATION_FORMULAS[draft.operationId].plainHelp}</div>
            </div>
            {/* Vector Inputs */}
            {(draft.operationId === 'vector.add' ||
              draft.operationId === 'vector.subtract' ||
              draft.operationId === 'vector.dot' ||
              draft.operationId === 'vector.norm') && (
              <>
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="wb-vec-a">Vector A (comma, space, or newline separated)</label>
                    <span className="muted mono small">
                      n = {parsedVecA.valid ? parsedVecA.values.length : 'invalid'}
                    </span>
                  </div>
                  <textarea
                    id="wb-vec-a"
                    rows={4}
                    className={`textarea ${!parsedVecA.valid ? 'input-error' : ''}`}
                    value={draft.vectorAText}
                    onChange={(e) => onChangeDraft({ ...draft, vectorAText: e.target.value })}
                  />
                  {!parsedVecA.valid && parsedVecA.error && (
                    <div className="error-banner" role="alert">
                      <span>{parsedVecA.error}</span>
                    </div>
                  )}
                </div>

                {draft.operationId !== 'vector.norm' && (
                  <div className="field">
                    <div className="field-label">
                      <label htmlFor="wb-vec-b">Vector B</label>
                      <span className="muted mono small">
                        n = {parsedVecB.valid ? parsedVecB.values.length : 'invalid'}
                      </span>
                    </div>
                    <textarea
                      id="wb-vec-b"
                      rows={4}
                      className={`textarea ${!parsedVecB.valid ? 'input-error' : ''}`}
                      value={draft.vectorBText}
                      onChange={(e) => onChangeDraft({ ...draft, vectorBText: e.target.value })}
                    />
                    {!parsedVecB.valid && parsedVecB.error && (
                      <div className="error-banner" role="alert">
                        <span>{parsedVecB.error}</span>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Matrix Inputs */}
            {(draft.operationId === 'matrix.add' ||
              draft.operationId === 'matrix.subtract' ||
              draft.operationId === 'matrix.multiply' ||
              draft.operationId === 'matrix.transpose') && (
              <>
                <MatrixGridEditor
                  idPrefix="wb-mat-a"
                  label="Matrix A"
                  textValue={draft.matrixAText}
                  onChangeText={(next) => onChangeDraft({ ...draft, matrixAText: next })}
                  parsed={parsedMatA}
                />
                {draft.operationId !== 'matrix.transpose' && (
                  <MatrixGridEditor
                    idPrefix="wb-mat-b"
                    label="Matrix B"
                    textValue={draft.matrixBText}
                    onChangeText={(next) => onChangeDraft({ ...draft, matrixBText: next })}
                    parsed={parsedMatB}
                  />
                )}
              </>
            )}

            {/* Linear System Inputs */}
            {draft.operationId === 'linear.solve' && (
              <>
                <MatrixGridEditor
                  idPrefix="wb-lin-a"
                  label="Coefficient Matrix A (n × n)"
                  textValue={draft.linearAText}
                  onChangeText={(next) => onChangeDraft({ ...draft, linearAText: next })}
                  parsed={parsedLinA}
                  forceSquare
                />

                <div className="field">
                  <div className="field-label">
                    <label htmlFor="wb-lin-b">Right-Hand Side Vector b (length n)</label>
                    <span className="muted mono small">
                      n = {parsedLinB.valid ? parsedLinB.values.length : 'invalid'}
                    </span>
                  </div>
                  <textarea
                    id="wb-lin-b"
                    rows={2}
                    className={`textarea ${!parsedLinB.valid ? 'input-error' : ''}`}
                    value={draft.linearBText}
                    onChange={(e) => onChangeDraft({ ...draft, linearBText: e.target.value })}
                  />
                  {!parsedLinB.valid && parsedLinB.error && (
                    <div className="error-banner" role="alert">
                      <span>{parsedLinB.error}</span>
                    </div>
                  )}
                </div>

                <div className="panel-secondary">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '13px' }}>
                        Numerical Settings (Solver &amp; Verification Tolerances)
                      </div>
                      <div className="muted small">
                        Configurable tolerances, not universal constants.
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setShowTolerances((s) => !s)}
                        aria-expanded={showTolerances}
                      >
                        {showTolerances ? 'Hide settings' : 'Customize'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          onChangeDraft({
                            ...draft,
                            tolerancesText: {
                              absPivotTol: String(DEFAULT_LINEAR_TOLERANCES.absPivotTol),
                              relPivotTol: String(DEFAULT_LINEAR_TOLERANCES.relPivotTol),
                              absResTol: String(DEFAULT_LINEAR_TOLERANCES.absResTol),
                              relResTol: String(DEFAULT_LINEAR_TOLERANCES.relResTol),
                            },
                          })
                        }
                      >
                        <RotateCcw size={12} aria-hidden="true" />
                        <span>Restore defaults</span>
                      </button>
                    </div>
                  </div>

                  {(showTolerances || !parsedTolerances.valid) && (
                    <div className="grid-2" style={{ marginTop: '12px' }}>
                      <div className="field">
                        <label htmlFor="tol-abs-piv" className="field-label">
                          Absolute pivot tolerance
                        </label>
                        <input
                          id="tol-abs-piv"
                          type="text"
                          className="input mono"
                          value={draft.tolerancesText.absPivotTol}
                          onChange={(e) =>
                            onChangeDraft({
                              ...draft,
                              tolerancesText: { ...draft.tolerancesText, absPivotTol: e.target.value },
                            })
                          }
                        />
                        <span className="muted small">Flags near-zero pivots below this floor.</span>
                      </div>
                      <div className="field">
                        <label htmlFor="tol-rel-piv" className="field-label">
                          Relative pivot threshold
                        </label>
                        <input
                          id="tol-rel-piv"
                          type="text"
                          className="input mono"
                          value={draft.tolerancesText.relPivotTol}
                          onChange={(e) =>
                            onChangeDraft({
                              ...draft,
                              tolerancesText: { ...draft.tolerancesText, relPivotTol: e.target.value },
                            })
                          }
                        />
                        <span className="muted small">Scales pivot warning threshold by ||A||∞.</span>
                      </div>
                      <div className="field">
                        <label htmlFor="tol-abs-res" className="field-label">
                          Absolute residual tolerance
                        </label>
                        <input
                          id="tol-abs-res"
                          type="text"
                          className="input mono"
                          value={draft.tolerancesText.absResTol}
                          onChange={(e) =>
                            onChangeDraft({
                              ...draft,
                              tolerancesText: { ...draft.tolerancesText, absResTol: e.target.value },
                            })
                          }
                        />
                        <span className="muted small">Base allowed error for ||b - Ax||∞.</span>
                      </div>
                      <div className="field">
                        <label htmlFor="tol-rel-res" className="field-label">
                          Relative residual tolerance
                        </label>
                        <input
                          id="tol-rel-res"
                          type="text"
                          className="input mono"
                          value={draft.tolerancesText.relResTol}
                          onChange={(e) =>
                            onChangeDraft({
                              ...draft,
                              tolerancesText: { ...draft.tolerancesText, relResTol: e.target.value },
                            })
                          }
                        />
                        <span className="muted small">Relative allowed error scaled by ||A||∞||x||∞ + ||b||∞.</span>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Statistics Inputs */}
            {draft.operationId === 'stats.describe' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${draft.statsMode === 'manual' ? 'btn-primary' : ''}`}
                    onClick={() => onChangeDraft({ ...draft, statsMode: 'manual' })}
                  >
                    Manual / Paste Values
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${draft.statsMode === 'csv' ? 'btn-primary' : ''}`}
                    onClick={() => onChangeDraft({ ...draft, statsMode: 'csv' })}
                  >
                    <FileSpreadsheet size={14} aria-hidden="true" />
                    <span>Import CSV</span>
                  </button>
                </div>

                {draft.statsMode === 'manual' ? (
                  <div className="field">
                    <div className="field-label">
                      <label htmlFor="wb-stats-manual">Numeric Dataset (1 to 100,000 finite values)</label>
                      <span className="muted mono small">
                        n = {parsedStatsManual.valid ? parsedStatsManual.values.length : 'invalid'}
                      </span>
                    </div>
                    <textarea
                      id="wb-stats-manual"
                      rows={5}
                      className={`textarea ${!parsedStatsManual.valid ? 'input-error' : ''}`}
                      value={draft.statsManualText}
                      onChange={(e) => onChangeDraft({ ...draft, statsManualText: e.target.value })}
                    />
                    {!parsedStatsManual.valid && parsedStatsManual.error && (
                      <div className="error-banner" role="alert">
                        <span>{parsedStatsManual.error}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="panel-secondary" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div className="field">
                      <label htmlFor="wb-csv-file" className="field-label">
                        CSV File (max 25 MB, max 100,000 data rows)
                      </label>
                      <input
                        id="wb-csv-file"
                        type="file"
                        accept=".csv,text/csv"
                        onChange={handleCsvFileUpload}
                        className="input"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="wb-csv-paste" className="field-label">
                        Or Paste CSV Content
                      </label>
                      <textarea
                        id="wb-csv-paste"
                        rows={4}
                        className="textarea"
                        value={draft.csvRawText}
                        onChange={(e) => {
                          setCsvFileError(null);
                          onChangeDraft({
                            ...draft,
                            csvFileName: draft.csvFileName || 'pasted.csv',
                            csvRawText: e.target.value,
                          });
                        }}
                        placeholder={'value,label\n2.0,sample1\n4.0,sample2'}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={draft.csvHasHeader}
                          onChange={(e) =>
                            onChangeDraft({ ...draft, csvHasHeader: e.target.checked, csvSelectedColumn: 0 })
                          }
                        />
                        <span className="small">First row is header</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={draft.csvSkipBlankRows}
                          onChange={(e) =>
                            onChangeDraft({ ...draft, csvSkipBlankRows: e.target.checked })
                          }
                        />
                        <span className="small">Skip blank rows in selected column</span>
                      </label>
                    </div>

                    {csvPreview && csvPreview.valid && (
                      <>
                        <div className="field">
                          <label htmlFor="wb-csv-col" className="field-label">
                            Select Numeric Column
                          </label>
                          <select
                            id="wb-csv-col"
                            className="select"
                            value={draft.csvSelectedColumn}
                            onChange={(e) =>
                              onChangeDraft({ ...draft, csvSelectedColumn: Number(e.target.value) })
                            }
                          >
                            {csvPreview.headers.map((h, idx) => (
                              <option key={idx} value={idx}>
                                {h} (Column {idx + 1})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="small muted">
                          Preview: {csvPreview.rowCount.toLocaleString()} rows × {csvPreview.columnCount}{' '}
                          columns
                          {csvExtracted?.valid && (
                            <>
                              {' '}
                              · Extracted <strong className="mono">{csvExtracted.values.length.toLocaleString()}</strong>{' '}
                              finite values
                              {csvExtracted.skippedBlankRows > 0
                                ? ` (${csvExtracted.skippedBlankRows} blank rows skipped)`
                                : ''}
                            </>
                          )}
                        </div>

                        <div className="table-scroll" style={{ maxHeight: '160px' }}>
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>#</th>
                                {csvPreview.headers.map((h, idx) => (
                                  <th key={idx}>{h}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {csvPreview.rows.slice(0, 6).map((row, rIdx) => (
                                <tr key={rIdx}>
                                  <td className="mono small muted">{rIdx + 1}</td>
                                  {csvPreview.headers.map((_, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="mono small"
                                      style={
                                        cIdx === draft.csvSelectedColumn
                                          ? { background: 'var(--accent-soft)' }
                                          : undefined
                                      }
                                    >
                                      {row[cIdx] ?? ''}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Metadata-only Label & Unit */}
            <div className="panel-secondary">
              <div style={{ fontWeight: 600, fontSize: '12px', marginBottom: '8px' }}>
                Optional Variable Metadata (does not alter numerical computation)
              </div>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="wb-var-label" className="field-label">
                    Dataset / Variable Label
                  </label>
                  <input
                    id="wb-var-label"
                    type="text"
                    className="input"
                    value={draft.label}
                    onChange={(e) => onChangeDraft({ ...draft, label: e.target.value })}
                    placeholder="e.g. Force vector"
                  />
                </div>
                <div className="field">
                  <label htmlFor="wb-var-unit" className="field-label">
                    Unit (unitless by default)
                  </label>
                  <input
                    id="wb-var-unit"
                    type="text"
                    className="input"
                    value={draft.unit}
                    onChange={(e) => onChangeDraft({ ...draft, unit: e.target.value })}
                    placeholder="e.g. N, m/s, unitless"
                  />
                </div>
              </div>
            </div>

            {!validation.valid && validation.error && (
              <div className="error-banner" role="alert">
                <AlertCircle size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{validation.error}</span>
              </div>
            )}
          </div>
        </section>

        {/* Right Result & Evidence Panel */}
        <section className="panel workbench-panel" aria-label="Computation Result and Evidence">
          {!activeRun ? (
            <div style={{ padding: '36px 16px', textAlign: 'center' }}>
              <h2 className="panel-title" style={{ marginBottom: '8px' }}>
                Ready to Compute
              </h2>
              <p className="muted" style={{ maxWidth: '48ch', margin: '0 auto' }}>
                Validate your inputs on the left and click <strong>Save &amp; Run</strong> to execute{' '}
                <strong>{opMeta.label}</strong> in the C17 WebAssembly engine. Results, algorithm
                parameters, and verification checks will appear here.
              </p>
            </div>
          ) : (
            <div>
              <div className="panel-header" style={{ marginBottom: '10px' }}>
                <div>
                  <div className="muted small" style={{ fontWeight: 600 }}>
                    {OPERATIONS_CATALOG[activeRun.run.operationId].label}
                    {activeRun.run.label ? ` · ${activeRun.run.label}` : ''}
                    {activeRun.run.unit ? ` (${activeRun.run.unit})` : ''}
                  </div>
                  <h2 className="section-title" style={{ marginTop: '2px' }}>
                    {activeRun.run.name}
                  </h2>
                </div>
                <StatusBadge state={activeRun.verification.state} />
              </div>

              <div className="tabs" role="tablist" aria-label="Result Details">
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultTab === 'result'}
                  className={`tab-btn ${resultTab === 'result' ? 'active' : ''}`}
                  onClick={() => setResultTab('result')}
                >
                  Result
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultTab === 'method'}
                  className={`tab-btn ${resultTab === 'method' ? 'active' : ''}`}
                  onClick={() => setResultTab('method')}
                >
                  Method
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultTab === 'verification'}
                  className={`tab-btn ${resultTab === 'verification' ? 'active' : ''}`}
                  onClick={() => setResultTab('verification')}
                >
                  Verification
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultTab === 'raw'}
                  className={`tab-btn ${resultTab === 'raw' ? 'active' : ''}`}
                  onClick={() => setResultTab('raw')}
                >
                  Raw Data
                </button>
              </div>

              {resultTab === 'result' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div
                    className={
                      activeRun.verification.state === 'FAILED'
                        ? 'error-banner'
                        : activeRun.verification.state === 'WARNING'
                          ? 'warning-banner'
                          : 'info-banner'
                    }
                  >
                    <span>{activeRun.verification.summary}</span>
                  </div>

                  {/* Presentation-only display precision bar */}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '10px',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      background: 'var(--bg-secondary)',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <label htmlFor="wb-disp-prec" className="small muted">
                        Display precision (presentation only):
                      </label>
                      <select
                        id="wb-disp-prec"
                        className="select"
                        style={{ width: '90px', padding: '4px 8px' }}
                        value={settings.precision}
                        onChange={(e) =>
                          onUpdateSettings({ ...settings, precision: Number(e.target.value) })
                        }
                      >
                        {[4, 6, 8, 10, 12, 15, 17].map((p) => (
                          <option key={p} value={p}>
                            {p} digits
                          </option>
                        ))}
                      </select>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={settings.scientificNotation}
                          onChange={(e) =>
                            onUpdateSettings({ ...settings, scientificNotation: e.target.checked })
                          }
                        />
                        <span className="small">Scientific</span>
                      </label>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-sm" onClick={handleCopyResult}>
                        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button type="button" className="btn btn-sm" onClick={handleExportCsv}>
                        <Download size={14} aria-hidden="true" />
                        <span>Export CSV</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!webCryptoOk}
                        onClick={handleExportRecord}
                        title={
                          webCryptoOk
                            ? 'Export self-contained .proofmath.json with SHA-256 checksum'
                            : 'Web Crypto API unavailable (requires HTTPS or localhost)'
                        }
                      >
                        <Download size={14} aria-hidden="true" />
                        <span>Export .proofmath.json</span>
                      </button>
                    </div>
                  </div>

                  {!webCryptoOk && (
                    <div className="warning-banner small">
                      <span>
                        Web Crypto API is unavailable in this non-secure context; integrity export
                        (.proofmath.json) is disabled.
                      </span>
                    </div>
                  )}

                  {/* Result Rendering by Kind */}
                  {activeRun.verification.state !== 'FAILED' && renderResultPayload(activeRun, settings)}

                  {/* Mathematical Visualization */}
                  <MathPlot run={activeRun} />

                  {/* Inline Run Rename & Note */}
                  <div className="panel-secondary">
                    <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '8px' }}>
                      Run Metadata &amp; Notes
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div className="field">
                        <label htmlFor="wb-edit-run-name" className="field-label">
                          Saved Run Name
                        </label>
                        <input
                          id="wb-edit-run-name"
                          type="text"
                          className="input"
                          value={nameEditDraft}
                          onChange={(e) => setNameEditDraft(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="wb-edit-run-note" className="field-label">
                          Experiment Note
                        </label>
                        <textarea
                          id="wb-edit-run-note"
                          rows={2}
                          className="textarea"
                          style={{ fontFamily: 'var(--font-sans)' }}
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="Record observations, parameter choices, or data provenance..."
                        />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={async () => {
                            await onUpdateRunNote(activeRun.run.id, noteDraft, nameEditDraft);
                            setNoteSavedMsg(true);
                            setTimeout(() => setNoteSavedMsg(false), 1800);
                          }}
                        >
                          <Save size={14} aria-hidden="true" />
                          <span>Save Metadata</span>
                        </button>
                        {noteSavedMsg && <span className="small muted">Saved locally.</span>}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {resultTab === 'method' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="kv-grid">
                    <div className="kv-box">
                      <div className="kv-label">Algorithm ID</div>
                      <div className="kv-value small">{activeRun.run.algorithmId}</div>
                    </div>
                    <div className="kv-box">
                      <div className="kv-label">Algorithm Version</div>
                      <div className="kv-value">{activeRun.run.algorithmVersion}</div>
                    </div>
                    <div className="kv-box">
                      <div className="kv-label">C Engine Version</div>
                      <div className="kv-value">{activeRun.run.engineVersion}</div>
                    </div>
                    <div className="kv-box">
                      <div className="kv-label">Engine Build ID</div>
                      <div className="kv-value small">{activeRun.run.engineBuildId}</div>
                    </div>
                    <div className="kv-box">
                      <div className="kv-label">Target</div>
                      <div className="kv-value">{activeRun.run.target}</div>
                    </div>
                    <div className="kv-box">
                      <div className="kv-label">Browser Environment UTC</div>
                      <div className="kv-value small">{activeRun.run.createdAt}</div>
                    </div>
                  </div>

                  <p className="muted small" style={{ margin: 0 }}>
                    Note: The UTC timestamp above is recorded by the local browser environment and is not
                    issued by a trusted timestamp authority.
                  </p>

                  <div className="panel-secondary">
                    <div style={{ fontWeight: 600, marginBottom: '6px' }}>
                      {OPERATIONS_CATALOG[activeRun.run.operationId].algorithmName}
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '18px' }}>
                      {OPERATIONS_CATALOG[activeRun.run.operationId].assumptions.map((a, idx) => (
                        <li key={idx} className="muted small" style={{ marginBottom: '4px' }}>
                          {a}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {activeRun.parameters.tolerances && (
                    <div className="panel-secondary">
                      <div style={{ fontWeight: 600, marginBottom: '8px' }}>Configured Tolerances</div>
                      <div className="kv-grid">
                        <div className="kv-box">
                          <div className="kv-label">abs_pivot_tol</div>
                          <div className="kv-value small">
                            {activeRun.parameters.tolerances.absPivotTol.toExponential(3)}
                          </div>
                        </div>
                        <div className="kv-box">
                          <div className="kv-label">rel_pivot_tol</div>
                          <div className="kv-value small">
                            {activeRun.parameters.tolerances.relPivotTol.toExponential(3)}
                          </div>
                        </div>
                        <div className="kv-box">
                          <div className="kv-label">abs_res_tol</div>
                          <div className="kv-value small">
                            {activeRun.parameters.tolerances.absResTol.toExponential(3)}
                          </div>
                        </div>
                        <div className="kv-box">
                          <div className="kv-label">rel_res_tol</div>
                          <div className="kv-value small">
                            {activeRun.parameters.tolerances.relResTol.toExponential(3)}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {resultTab === 'verification' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {activeRun.verification.warnings.map((w, i) => (
                    <div key={i} className="warning-banner">
                      <span>{w}</span>
                    </div>
                  ))}

                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Check</th>
                          <th>State</th>
                          <th>Detail</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeRun.verification.checks.map((chk, idx) => (
                          <tr key={idx}>
                            <td style={{ fontWeight: 600 }}>{chk.name}</td>
                            <td>
                              <StatusBadge state={chk.state} />
                            </td>
                            <td>{chk.detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {activeRun.verification.linearEvidence && (
                    <div className="panel-secondary" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div style={{ fontWeight: 600 }}>
                        Linear-System Residual &amp; Backward-Error Evidence
                      </div>
                      <div className="kv-grid">
                        <div className="kv-box">
                          <div className="kv-label">||r||∞</div>
                          <div className="kv-value small">
                            {activeRun.verification.linearEvidence.normRInf.toExponential(6)}
                          </div>
                        </div>
                        <div className="kv-box">
                          <div className="kv-label">Residual Threshold</div>
                          <div className="kv-value small">
                            {activeRun.verification.linearEvidence.residualThreshold.toExponential(6)}
                          </div>
                        </div>
                        <div className="kv-box">
                          <div className="kv-label">Normwise Backward Error</div>
                          <div className="kv-value small">
                            {activeRun.verification.linearEvidence.backwardErrorDefined &&
                            activeRun.verification.linearEvidence.backwardError !== null
                              ? activeRun.verification.linearEvidence.backwardError.toExponential(6)
                              : 'Undefined (||A||∞||x||∞ + ||b||∞ = 0)'}
                          </div>
                        </div>
                        <div className="kv-box">
                          <div className="kv-label">min |pivot|</div>
                          <div className="kv-value small">
                            {activeRun.verification.linearEvidence.minPivotAbs.toExponential(6)}
                          </div>
                        </div>
                        <div className="kv-box">
                          <div className="kv-label">||A||∞</div>
                          <div className="kv-value small">
                            {activeRun.verification.linearEvidence.normAInf.toExponential(6)}
                          </div>
                        </div>
                        <div className="kv-box">
                          <div className="kv-label">||x||∞</div>
                          <div className="kv-value small">
                            {activeRun.verification.linearEvidence.normXInf.toExponential(6)}
                          </div>
                        </div>
                        <div className="kv-box">
                          <div className="kv-label">||b||∞</div>
                          <div className="kv-value small">
                            {activeRun.verification.linearEvidence.normBInf.toExponential(6)}
                          </div>
                        </div>
                      </div>
                      <p className="muted small" style={{ margin: 0 }}>
                        A small residual and backward error indicate that the computed solution x
                        satisfies A x ≈ b to the stated tolerance; this does not guarantee a small
                        forward error ||x - x_exact|| when A is ill-conditioned.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {resultTab === 'raw' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div className="kv-grid">
                    <div className="kv-box">
                      <div className="kv-label">Canonicalization</div>
                      <div className="kv-value small">{activeRun.integrity.canonicalization}</div>
                    </div>
                    <div className="kv-box">
                      <div className="kv-label">Hash Algorithm</div>
                      <div className="kv-value small">{activeRun.integrity.hashAlgorithm}</div>
                    </div>
                    <div className="kv-box">
                      <div className="kv-label">Input Fingerprint (SHA-256)</div>
                      <div className="kv-value small">{activeRun.integrity.inputFingerprint}</div>
                    </div>
                    <div className="kv-box">
                      <div className="kv-label">Package Checksum (SHA-256)</div>
                      <div className="kv-value small">{activeRun.integrity.payloadHash}</div>
                    </div>
                  </div>

                  <pre
                    className="panel-secondary mono small"
                    style={{ margin: 0, overflowX: 'auto', maxHeight: '360px' }}
                  >
                    {JSON.stringify(activeRun, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function renderResultPayload(run: RunRecord, settings: DisplaySettings) {
  const res = run.result;
  if (res.kind === 'scalar') {
    return (
      <div className="kv-box" style={{ padding: '16px' }}>
        <div className="kv-label">Computed Scalar Output</div>
        <div className="kv-value" style={{ fontSize: '24px' }}>
          {formatNumber(res.value, settings)}
        </div>
        <div className="muted small mono" style={{ marginTop: '6px' }}>
          Full binary64 value: {res.value.toString()}
        </div>
      </div>
    );
  }

  if (res.kind === 'vector') {
    const slice = res.values.slice(0, 250);
    return (
      <div>
        <div className="small muted" style={{ marginBottom: '6px' }}>
          Vector length: <span className="mono">{res.values.length}</span>
          {res.values.length > slice.length ? ` (showing first ${slice.length} rows; export CSV for full vector)` : ''}
        </div>
        <div className="table-scroll" style={{ maxHeight: '300px' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '90px' }}>Index</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {slice.map((val, idx) => (
                <tr key={idx}>
                  <td className="mono muted">{idx + 1}</td>
                  <td className="mono">{formatNumber(val, settings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (res.kind === 'matrix') {
    const maxPreviewRows = Math.min(res.rows, 32);
    const maxPreviewCols = Math.min(res.cols, 32);
    return (
      <div>
        <div className="small muted" style={{ marginBottom: '6px' }}>
          Output dimensions: <span className="mono">{res.rows} × {res.cols}</span>
          {(res.rows > maxPreviewRows || res.cols > maxPreviewCols)
            ? ` (previewing top-left ${maxPreviewRows}×${maxPreviewCols}; export CSV for full matrix)`
            : ''}
        </div>
        <div className="table-scroll" style={{ maxHeight: '340px' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Row \ Col</th>
                {Array.from({ length: maxPreviewCols }, (_, c) => (
                  <th key={c} className="mono">
                    c{c + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: maxPreviewRows }, (_, r) => (
                <tr key={r}>
                  <td className="mono muted">r{r + 1}</td>
                  {Array.from({ length: maxPreviewCols }, (_, c) => (
                    <td key={c} className="mono">
                      {formatNumber(res.values[r * res.cols + c] ?? 0, settings)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (res.kind === 'linear-solution') {
    return (
      <div>
        <div className="small muted" style={{ marginBottom: '6px' }}>
          Solution vector <span className="mono">x</span> and residual <span className="mono">r = b - Ax</span> (dimension {res.x.length})
        </div>
        <div className="table-scroll" style={{ maxHeight: '320px' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Component</th>
                <th>Solution x[i]</th>
                <th>Residual r[i]</th>
              </tr>
            </thead>
            <tbody>
              {res.x.map((xv, i) => (
                <tr key={i}>
                  <td className="mono muted">x{i + 1}</td>
                  <td className="mono">{formatNumber(xv, settings)}</td>
                  <td className="mono">{(res.residual[i] ?? 0).toExponential(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // statistics
  return (
    <div className="kv-grid">
      <div className="kv-box">
        <div className="kv-label">Count (n)</div>
        <div className="kv-value">{res.count.toLocaleString()}</div>
      </div>
      <div className="kv-box">
        <div className="kv-label">Minimum</div>
        <div className="kv-value">{formatNumber(res.min, settings)}</div>
      </div>
      <div className="kv-box">
        <div className="kv-label">Maximum</div>
        <div className="kv-value">{formatNumber(res.max, settings)}</div>
      </div>
      <div className="kv-box">
        <div className="kv-label">Mean</div>
        <div className="kv-value">{formatNumber(res.mean, settings)}</div>
      </div>
      <div className="kv-box">
        <div className="kv-label">Median</div>
        <div className="kv-value">{formatNumber(res.median, settings)}</div>
      </div>
      <div className="kv-box">
        <div className="kv-label">Population Variance</div>
        <div className="kv-value">{formatNumber(res.popVariance, settings)}</div>
      </div>
      <div className="kv-box">
        <div className="kv-label">Population Std. Dev.</div>
        <div className="kv-value">{formatNumber(res.popStddev, settings)}</div>
      </div>
      <div className="kv-box">
        <div className="kv-label">Sample Variance</div>
        <div className="kv-value">
          {res.sampleDefined && res.sampleVariance !== null
            ? formatNumber(res.sampleVariance, settings)
            : 'not defined for n < 2'}
        </div>
      </div>
      <div className="kv-box">
        <div className="kv-label">Sample Std. Dev.</div>
        <div className="kv-value">
          {res.sampleDefined && res.sampleStddev !== null
            ? formatNumber(res.sampleStddev, settings)
            : 'not defined for n < 2'}
        </div>
      </div>
    </div>
  );
}

function formatResultForCopy(run: RunRecord, settings: DisplaySettings): string {
  const res = run.result;
  if (res.kind === 'scalar') return formatNumber(res.value, settings);
  if (res.kind === 'vector') return res.values.map((v) => formatNumber(v, settings)).join(', ');
  if (res.kind === 'matrix') {
    const lines: string[] = [];
    for (let r = 0; r < res.rows; r++) {
      lines.push(
        res.values
          .slice(r * res.cols, (r + 1) * res.cols)
          .map((v) => formatNumber(v, settings))
          .join(', ')
      );
    }
    return lines.join('\n');
  }
  if (res.kind === 'linear-solution') {
    return res.x.map((v, i) => `x${i + 1} = ${formatNumber(v, settings)}`).join('\n');
  }
  return [
    `count: ${res.count}`,
    `min: ${formatNumber(res.min, settings)}`,
    `max: ${formatNumber(res.max, settings)}`,
    `mean: ${formatNumber(res.mean, settings)}`,
    `median: ${formatNumber(res.median, settings)}`,
    `popVariance: ${formatNumber(res.popVariance, settings)}`,
    `popStddev: ${formatNumber(res.popStddev, settings)}`,
    `sampleVariance: ${res.sampleDefined && res.sampleVariance !== null ? formatNumber(res.sampleVariance, settings) : 'not defined for n < 2'}`,
    `sampleStddev: ${res.sampleDefined && res.sampleStddev !== null ? formatNumber(res.sampleStddev, settings) : 'not defined for n < 2'}`,
  ].join('\n');
}
