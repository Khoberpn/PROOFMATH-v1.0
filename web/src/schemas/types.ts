export type OperationId =
  | 'vector.add'
  | 'vector.subtract'
  | 'vector.dot'
  | 'vector.norm'
  | 'matrix.add'
  | 'matrix.subtract'
  | 'matrix.multiply'
  | 'matrix.transpose'
  | 'linear.solve'
  | 'stats.describe';

export type VerificationState =
  | 'VERIFIED'
  | 'WARNING'
  | 'FAILED'
  | 'NOT_APPLICABLE';

export interface NumericCapabilities {
  supported: boolean;
  radix: number;
  mantDig: number;
  maxExp: number;
  minExp: number;
  sizeofDouble: number;
  summary: string;
}

export interface EngineInfo {
  ready: boolean;
  error: string | null;
  engineVersion: string;
  engineBuildId: string;
  target: 'wasm' | 'native';
  capabilities: NumericCapabilities | null;
}

export interface LinearTolerances {
  absPivotTol: number;
  relPivotTol: number;
  absResTol: number;
  relResTol: number;
}

export const DEFAULT_LINEAR_TOLERANCES: LinearTolerances = {
  absPivotTol: 1e-14,
  relPivotTol: 1e-12,
  absResTol: 1e-12,
  relResTol: 1e-10,
};

export const APP_VERSION = '1.0.0';

export type NormalizedInput =
  | { kind: 'vector-pair'; a: number[]; b: number[] }
  | { kind: 'vector-single'; a: number[] }
  | {
      kind: 'matrix-pair';
      aRows: number;
      aCols: number;
      a: number[];
      bRows: number;
      bCols: number;
      b: number[];
    }
  | { kind: 'matrix-single'; rows: number; cols: number; a: number[] }
  | { kind: 'linear-system'; n: number; a: number[]; b: number[] }
  | {
      kind: 'statistics';
      values: number[];
      source?: {
        mode: 'manual' | 'csv';
        fileName?: string;
        columnName?: string;
        hasHeader?: boolean;
        skippedBlankRows?: number;
      };
    };

export interface RunParameters {
  tolerances?: LinearTolerances;
  skipBlankRows?: boolean;
  hasHeader?: boolean;
  selectedColumn?: string;
}

export type RunResult =
  | { kind: 'vector'; values: number[] }
  | { kind: 'scalar'; value: number }
  | { kind: 'matrix'; rows: number; cols: number; values: number[] }
  | { kind: 'linear-solution'; x: number[]; residual: number[] }
  | {
      kind: 'statistics';
      count: number;
      min: number;
      max: number;
      mean: number;
      median: number;
      popVariance: number;
      popStddev: number;
      sampleVariance: number | null;
      sampleStddev: number | null;
      sampleDefined: boolean;
    };

export interface VerificationCheckItem {
  name: string;
  passed: boolean;
  state: VerificationState;
  detail: string;
}

export interface LinearVerificationEvidence {
  dimension: number;
  absPivotTol: number;
  relPivotTol: number;
  absResTol: number;
  relResTol: number;
  normRInf: number;
  normAInf: number;
  normXInf: number;
  normBInf: number;
  backwardError: number | null;
  backwardErrorDefined: boolean;
  residualThreshold: number;
  residualPassed: boolean;
  nearSingular: boolean;
  minPivotAbs: number;
}

export interface VerificationReport {
  state: VerificationState;
  summary: string;
  warnings: string[];
  checks: VerificationCheckItem[];
  linearEvidence?: LinearVerificationEvidence;
}

export interface RunRecord {
  format: 'proofmath-run';
  schemaVersion: '1.0';
  run: {
    id: string;
    name: string;
    note: string;
    experimentId?: string;
    createdAt: string;
    appVersion: string;
    engineVersion: string;
    engineBuildId: string;
    target: 'wasm' | 'native';
    runtimeInfo: string;
    operationId: OperationId;
    algorithmId: string;
    algorithmVersion: string;
    label?: string;
    unit?: string;
  };
  input: NormalizedInput;
  parameters: RunParameters;
  result: RunResult;
  verification: VerificationReport;
  integrity: {
    canonicalization: 'RFC8785-JCS';
    hashAlgorithm: 'SHA-256';
    inputFingerprint: string;
    payloadHash: string;
  };
}

export interface Experiment {
  id: string;
  title: string;
  description: string;
  operationId: OperationId;
  createdAt: string;
  updatedAt: string;
}

export type NumberFormatMode = 'decimal' | 'significant';

export interface DisplaySettings {
  theme: 'light' | 'dark' | 'system';
  numberMode: NumberFormatMode;
  precision: number;
  scientificNotation: boolean;
  defaultTolerances: LinearTolerances;
  defaultCsvHasHeader: boolean;
}

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  theme: 'system',
  numberMode: 'significant',
  precision: 10,
  scientificNotation: false,
  defaultTolerances: { ...DEFAULT_LINEAR_TOLERANCES },
  defaultCsvHasHeader: true,
};

export interface OperationMetadata {
  id: OperationId;
  group: 'Vector' | 'Matrix' | 'Linear System' | 'Statistics';
  label: string;
  shortLabel: string;
  algorithmId: string;
  algorithmVersion: string;
  algorithmName: string;
  description: string;
  assumptions: string[];
}

export const OPERATIONS_CATALOG: Record<OperationId, OperationMetadata> = {
  'vector.add': {
    id: 'vector.add',
    group: 'Vector',
    label: 'Vector Addition (A + B)',
    shortLabel: 'Vector Add',
    algorithmId: 'elementwise-vector-add',
    algorithmVersion: '1.0',
    algorithmName: 'Element-wise IEEE 754 binary64 addition',
    description: 'Computes element-wise sum C[i] = A[i] + B[i] for equal-length vectors.',
    assumptions: [
      'Vector length between 1 and 10,000 inclusive.',
      'All entries must be finite binary64 floating-point numbers.',
      'Lengths must match exactly; no implicit padding or truncation.',
    ],
  },
  'vector.subtract': {
    id: 'vector.subtract',
    group: 'Vector',
    label: 'Vector Subtraction (A - B)',
    shortLabel: 'Vector Subtract',
    algorithmId: 'elementwise-vector-subtract',
    algorithmVersion: '1.0',
    algorithmName: 'Element-wise IEEE 754 binary64 subtraction',
    description: 'Computes element-wise difference C[i] = A[i] - B[i] for equal-length vectors.',
    assumptions: [
      'Vector length between 1 and 10,000 inclusive.',
      'All entries must be finite binary64 floating-point numbers.',
      'Lengths must match exactly; no implicit padding or truncation.',
    ],
  },
  'vector.dot': {
    id: 'vector.dot',
    group: 'Vector',
    label: 'Dot Product (A · B)',
    shortLabel: 'Dot Product',
    algorithmId: 'neumaier-compensated-dot-product',
    algorithmVersion: '1.0',
    algorithmName: 'Neumaier compensated summation dot product',
    description: 'Computes Σ A[i]·B[i] with Neumaier running error compensation.',
    assumptions: [
      'Vector length between 1 and 10,000 inclusive.',
      'Compensated summation reduces catastrophic cancellation compared to naive summation.',
      'Intermediate products and sums are checked for overflow/non-finiteness.',
    ],
  },
  'vector.norm': {
    id: 'vector.norm',
    group: 'Vector',
    label: 'Euclidean Norm (||A||₂)',
    shortLabel: 'Euclidean Norm',
    algorithmId: 'scaled-sum-of-squares-norm2',
    algorithmVersion: '1.0',
    algorithmName: 'Scaled sum-of-squares 2-norm',
    description: 'Computes ||A||₂ using dynamic scaling to reduce avoidable overflow and underflow.',
    assumptions: [
      'Vector length between 1 and 10,000 inclusive.',
      'Uses dynamic scale factor tracking instead of naive squaring.',
    ],
  },
  'matrix.add': {
    id: 'matrix.add',
    group: 'Matrix',
    label: 'Matrix Addition (A + B)',
    shortLabel: 'Matrix Add',
    algorithmId: 'elementwise-matrix-add',
    algorithmVersion: '1.0',
    algorithmName: 'Element-wise row-major matrix addition',
    description: 'Computes C = A + B for matrices of identical dimensions.',
    assumptions: [
      'Dimensions between 1×1 and 128×128 inclusive.',
      'Matrices must be rectangular with identical row and column counts.',
    ],
  },
  'matrix.subtract': {
    id: 'matrix.subtract',
    group: 'Matrix',
    label: 'Matrix Subtraction (A - B)',
    shortLabel: 'Matrix Subtract',
    algorithmId: 'elementwise-matrix-subtract',
    algorithmVersion: '1.0',
    algorithmName: 'Element-wise row-major matrix subtraction',
    description: 'Computes C = A - B for matrices of identical dimensions.',
    assumptions: [
      'Dimensions between 1×1 and 128×128 inclusive.',
      'Matrices must be rectangular with identical row and column counts.',
    ],
  },
  'matrix.multiply': {
    id: 'matrix.multiply',
    group: 'Matrix',
    label: 'Matrix Multiplication (A × B)',
    shortLabel: 'Matrix Multiply',
    algorithmId: 'compensated-row-major-matmul',
    algorithmVersion: '1.0',
    algorithmName: 'Standard triple-loop matrix product with Neumaier inner compensation',
    description: 'Computes C(m × p) = A(m × n) × B(n × p).',
    assumptions: [
      'Dimensions between 1 and 128 inclusive per axis.',
      'Requires A.columns == B.rows.',
      'Output entries are checked for non-finite overflow.',
    ],
  },
  'matrix.transpose': {
    id: 'matrix.transpose',
    group: 'Matrix',
    label: 'Matrix Transpose (Aᵀ)',
    shortLabel: 'Matrix Transpose',
    algorithmId: 'row-major-matrix-transpose',
    algorithmVersion: '1.0',
    algorithmName: 'Explicit index-swap matrix transpose',
    description: 'Computes Aᵀ(n × m) from A(m × n).',
    assumptions: [
      'Dimensions between 1×1 and 128×128 inclusive.',
      'Input matrix must be rectangular with finite binary64 entries.',
    ],
  },
  'linear.solve': {
    id: 'linear.solve',
    group: 'Linear System',
    label: 'Linear System Solve (A x = b)',
    shortLabel: 'Linear Solver',
    algorithmId: 'gaussian-elimination-partial-pivoting',
    algorithmVersion: '1.0',
    algorithmName: 'Gaussian elimination with partial pivoting + independent residual verifier',
    description:
      'Solves A x = b on working buffers, then independently recomputes r = b - A x from unmodified inputs.',
    assumptions: [
      'A must be square n × n with 1 ≤ n ≤ 128 and b of length n.',
      'Zero pivot stops the solve as singular; small pivots set a NEAR_SINGULAR warning.',
      'A small residual/backward error does not guarantee small forward error for ill-conditioned A.',
    ],
  },
  'stats.describe': {
    id: 'stats.describe',
    group: 'Statistics',
    label: 'Descriptive Statistics',
    shortLabel: 'Statistics',
    algorithmId: 'welford-online-and-sorted-median',
    algorithmVersion: '1.0',
    algorithmName: "Welford's online algorithm + non-mutating sorted median",
    description:
      'Computes count, min, max, mean, median, population variance/std. dev., and sample variance/std. dev.',
    assumptions: [
      'Dataset contains 1 to 100,000 finite binary64 values.',
      'Median sorts an internal copy without mutating the supplied data.',
      'For n = 1, sample variance and sample standard deviation are undefined.',
    ],
  },
};
