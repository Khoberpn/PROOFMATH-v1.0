import {
  APP_VERSION,
  DisplaySettings,
  NormalizedInput,
  OPERATIONS_CATALOG,
  OperationId,
  RunParameters,
  RunRecord,
  RunResult,
  VerificationReport,
} from './types';
import { canonicalizeJCS, isWebCryptoAvailable, sha256Hex } from './jcs';

const MAX_IMPORT_BYTES = 30 * 1024 * 1024;
const MAX_VECTOR_LEN = 10000;
const MAX_MATRIX_DIM = 128;
const MAX_STATS_LEN = 100000;

export function generateUuid(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function computeInputFingerprint(
  operationId: OperationId,
  algorithmId: string,
  algorithmVersion: string,
  input: NormalizedInput,
  parameters: RunParameters
): Promise<string> {
  const canonical = canonicalizeJCS({
    operationId,
    algorithmId,
    algorithmVersion,
    input,
    parameters,
  });
  return sha256Hex(canonical);
}

export function payloadWithoutHash(record: RunRecord): Record<string, unknown> {
  return {
    format: record.format,
    schemaVersion: record.schemaVersion,
    run: record.run,
    input: record.input,
    parameters: record.parameters,
    result: record.result,
    verification: record.verification,
    integrity: {
      canonicalization: record.integrity.canonicalization,
      hashAlgorithm: record.integrity.hashAlgorithm,
      inputFingerprint: record.integrity.inputFingerprint,
    },
  };
}

export async function buildRunRecord(params: {
  id?: string;
  name: string;
  note?: string;
  experimentId?: string;
  createdAt?: string;
  engineVersion: string;
  engineBuildId: string;
  target: 'wasm' | 'native';
  runtimeInfo: string;
  operationId: OperationId;
  label?: string;
  unit?: string;
  input: NormalizedInput;
  parameters: RunParameters;
  result: RunResult;
  verification: VerificationReport;
}): Promise<RunRecord> {
  const meta = OPERATIONS_CATALOG[params.operationId];
  const id = params.id ?? generateUuid();
  const createdAt = params.createdAt ?? new Date().toISOString();
  const canHash = isWebCryptoAvailable();

  const inputFingerprint = canHash
    ? await computeInputFingerprint(
        params.operationId,
        meta.algorithmId,
        meta.algorithmVersion,
        params.input,
        params.parameters
      )
    : '0'.repeat(64);

  const draft: RunRecord = {
    format: 'proofmath-run',
    schemaVersion: '1.0',
    run: {
      id,
      name: params.name.trim() || `${meta.shortLabel} Run`,
      note: params.note ?? '',
      ...(params.experimentId ? { experimentId: params.experimentId } : {}),
      createdAt,
      appVersion: APP_VERSION,
      engineVersion: params.engineVersion,
      engineBuildId: params.engineBuildId,
      target: params.target,
      runtimeInfo: params.runtimeInfo,
      operationId: params.operationId,
      algorithmId: meta.algorithmId,
      algorithmVersion: meta.algorithmVersion,
      ...(params.label?.trim() ? { label: params.label.trim() } : {}),
      ...(params.unit?.trim() ? { unit: params.unit.trim() } : {}),
    },
    input: params.input,
    parameters: params.parameters,
    result: params.result,
    verification: params.verification,
    integrity: {
      canonicalization: 'RFC8785-JCS',
      hashAlgorithm: 'SHA-256',
      inputFingerprint,
      payloadHash: '0'.repeat(64),
    },
  };

  if (canHash) {
    const canonicalPayload = canonicalizeJCS(payloadWithoutHash(draft));
    draft.integrity.payloadHash = await sha256Hex(canonicalPayload);
  }

  return draft;
}

export async function recomputeRecordHashes(record: RunRecord): Promise<RunRecord> {
  const inputFingerprint = await computeInputFingerprint(
    record.run.operationId,
    record.run.algorithmId,
    record.run.algorithmVersion,
    record.input,
    record.parameters
  );
  const updated: RunRecord = {
    ...record,
    integrity: {
      canonicalization: 'RFC8785-JCS',
      hashAlgorithm: 'SHA-256',
      inputFingerprint,
      payloadHash: '0'.repeat(64),
    },
  };
  updated.integrity.payloadHash = await sha256Hex(canonicalizeJCS(payloadWithoutHash(updated)));
  return updated;
}

export interface ImportValidationResult {
  schemaValid: boolean;
  integrityVerified: boolean;
  expectedHash: string;
  computedHash: string;
  expectedInputFingerprint: string;
  computedInputFingerprint: string;
  record: RunRecord | null;
  error: string | null;
  warnings: string[];
}

function assertAllNumbersFinite(val: unknown, path = 'root'): string | null {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) {
      return `Non-finite number encountered at ${path}.`;
    }
    return null;
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      const err = assertAllNumbersFinite(val[i], `${path}[${i}]`);
      if (err) return err;
    }
    return null;
  }
  if (val !== null && typeof val === 'object') {
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const err = assertAllNumbersFinite(v, `${path}.${k}`);
      if (err) return err;
    }
  }
  return null;
}

function validateInputSizes(input: NormalizedInput): string | null {
  switch (input.kind) {
    case 'vector-pair':
      if (input.a.length < 1 || input.a.length > MAX_VECTOR_LEN || input.b.length < 1 || input.b.length > MAX_VECTOR_LEN) {
        return `Vector lengths must be between 1 and ${MAX_VECTOR_LEN}.`;
      }
      return null;
    case 'vector-single':
      if (input.a.length < 1 || input.a.length > MAX_VECTOR_LEN) {
        return `Vector length must be between 1 and ${MAX_VECTOR_LEN}.`;
      }
      return null;
    case 'matrix-pair':
      if (
        input.aRows < 1 || input.aRows > MAX_MATRIX_DIM ||
        input.aCols < 1 || input.aCols > MAX_MATRIX_DIM ||
        input.bRows < 1 || input.bRows > MAX_MATRIX_DIM ||
        input.bCols < 1 || input.bCols > MAX_MATRIX_DIM ||
        input.a.length !== input.aRows * input.aCols ||
        input.b.length !== input.bRows * input.bCols
      ) {
        return `Matrix dimensions must be between 1 and ${MAX_MATRIX_DIM} with matching element counts.`;
      }
      return null;
    case 'matrix-single':
      if (
        input.rows < 1 || input.rows > MAX_MATRIX_DIM ||
        input.cols < 1 || input.cols > MAX_MATRIX_DIM ||
        input.a.length !== input.rows * input.cols
      ) {
        return `Matrix dimensions must be between 1 and ${MAX_MATRIX_DIM} with matching element count.`;
      }
      return null;
    case 'linear-system':
      if (
        input.n < 1 || input.n > MAX_MATRIX_DIM ||
        input.a.length !== input.n * input.n ||
        input.b.length !== input.n
      ) {
        return `Linear system dimension must be between 1 and ${MAX_MATRIX_DIM} with n*n A and n b.`;
      }
      return null;
    case 'statistics':
      if (input.values.length < 1 || input.values.length > MAX_STATS_LEN) {
        return `Statistics dataset length must be between 1 and ${MAX_STATS_LEN}.`;
      }
      return null;
  }
}

export async function validateAndVerifyImportedRunRecord(
  rawText: string
): Promise<ImportValidationResult> {
  const emptyFail = (error: string): ImportValidationResult => ({
    schemaValid: false,
    integrityVerified: false,
    expectedHash: '',
    computedHash: '',
    expectedInputFingerprint: '',
    computedInputFingerprint: '',
    record: null,
    error,
    warnings: [],
  });

  if (!isWebCryptoAvailable()) {
    return emptyFail(
      'Web Crypto API is unavailable in this environment. Integrity verification requires HTTPS or localhost.'
    );
  }

  if (new Blob([rawText]).size > MAX_IMPORT_BYTES) {
    return emptyFail('Imported file exceeds the 30 MB safety limit.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return emptyFail(`Malformed JSON file: ${err instanceof Error ? err.message : 'parse error'}`);
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return emptyFail('Run record must be a JSON object.');
  }

  const rec = parsed as Partial<RunRecord>;
  if (rec.format !== 'proofmath-run') {
    return emptyFail('Invalid format identifier. Expected "proofmath-run".');
  }
  if (typeof rec.schemaVersion !== 'string') {
    return emptyFail('Missing schemaVersion field.');
  }
  const [major] = rec.schemaVersion.split('.');
  if (major !== '1') {
    return emptyFail(
      `Unsupported major schema version "${rec.schemaVersion}". PROOFMATH v1.0 supports 1.x schemas only.`
    );
  }
  if (rec.schemaVersion !== '1.0') {
    return emptyFail(`Unsupported schema version "${rec.schemaVersion}". Expected "1.0".`);
  }

  const finiteErr = assertAllNumbersFinite(rec);
  if (finiteErr) {
    return emptyFail(finiteErr);
  }

  if (!rec.run || !rec.input || !rec.parameters || !rec.result || !rec.verification || !rec.integrity) {
    return emptyFail('Run record is missing one or more required top-level sections.');
  }

  if (!(rec.run.operationId in OPERATIONS_CATALOG)) {
    return emptyFail(`Unknown operationId "${String(rec.run.operationId)}".`);
  }

  const sizeErr = validateInputSizes(rec.input);
  if (sizeErr) {
    return emptyFail(sizeErr);
  }

  if (
    rec.integrity.canonicalization !== 'RFC8785-JCS' ||
    rec.integrity.hashAlgorithm !== 'SHA-256' ||
    typeof rec.integrity.payloadHash !== 'string' ||
    typeof rec.integrity.inputFingerprint !== 'string'
  ) {
    return emptyFail('Invalid integrity metadata block.');
  }

  const fullRec = rec as RunRecord;
  const computedHash = await sha256Hex(canonicalizeJCS(payloadWithoutHash(fullRec)));
  const computedInputFingerprint = await computeInputFingerprint(
    fullRec.run.operationId,
    fullRec.run.algorithmId,
    fullRec.run.algorithmVersion,
    fullRec.input,
    fullRec.parameters
  );

  const hashMatches = computedHash === fullRec.integrity.payloadHash;
  const fpMatches = computedInputFingerprint === fullRec.integrity.inputFingerprint;
  const integrityVerified = hashMatches && fpMatches;
  const warnings: string[] = [];

  if (!integrityVerified) {
    warnings.push(
      'Integrity check failed: the file payload has been modified or does not match its stored SHA-256 checksum.'
    );
  }

  return {
    schemaValid: true,
    integrityVerified,
    expectedHash: fullRec.integrity.payloadHash,
    computedHash,
    expectedInputFingerprint: fullRec.integrity.inputFingerprint,
    computedInputFingerprint,
    record: fullRec,
    error: integrityVerified ? null : 'Integrity check failed: checksum mismatch.',
    warnings,
  };
}

export function formatNumber(value: number, settings: DisplaySettings): string {
  if (!Number.isFinite(value)) {
    return String(value);
  }
  const normalized = Object.is(value, -0) ? 0 : value;
  const prec = Math.max(1, Math.min(17, Math.floor(settings.precision)));
  if (settings.scientificNotation) {
    return normalized.toExponential(Math.min(prec, 16));
  }
  if (settings.numberMode === 'decimal') {
    return normalized.toFixed(Math.min(prec, 15));
  }
  if (normalized === 0) {
    return '0';
  }
  const absVal = Math.abs(normalized);
  if (absVal >= 1e12 || absVal < 1e-6) {
    return normalized.toExponential(Math.min(prec - 1, 16));
  }
  return Number(normalized.toPrecision(prec)).toString();
}

export function exportResultToCsv(record: RunRecord): string {
  const res = record.result;
  if (res.kind === 'scalar') {
    return `operation,value\n${record.run.operationId},${res.value}\n`;
  }
  if (res.kind === 'vector') {
    return ['index,value', ...res.values.map((v, i) => `${i + 1},${v}`)].join('\n') + '\n';
  }
  if (res.kind === 'matrix') {
    const rows: string[] = [];
    for (let r = 0; r < res.rows; r++) {
      const rowSlice = res.values.slice(r * res.cols, (r + 1) * res.cols);
      rows.push(rowSlice.join(','));
    }
    return rows.join('\n') + '\n';
  }
  if (res.kind === 'linear-solution') {
    const header = 'index,x,residual';
    const lines = res.x.map((xv, i) => `${i + 1},${xv},${res.residual[i] ?? ''}`);
    return [header, ...lines].join('\n') + '\n';
  }
  const sampleVar = res.sampleDefined && res.sampleVariance !== null ? String(res.sampleVariance) : 'undefined (n < 2)';
  const sampleStd = res.sampleDefined && res.sampleStddev !== null ? String(res.sampleStddev) : 'undefined (n < 2)';
  return [
    'metric,value',
    `count,${res.count}`,
    `min,${res.min}`,
    `max,${res.max}`,
    `mean,${res.mean}`,
    `median,${res.median}`,
    `popVariance,${res.popVariance}`,
    `popStddev,${res.popStddev}`,
    `sampleVariance,${sampleVar}`,
    `sampleStddev,${sampleStd}`,
  ].join('\n') + '\n';
}
