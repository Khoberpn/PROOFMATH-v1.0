import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error node:fs available in Vitest
import fs from 'node:fs';
// @ts-expect-error node:path available in Vitest
import path from 'node:path';
// @ts-expect-error node:url available in Vitest
import { fileURLToPath } from 'node:url';
import { WasmEngineAdapter } from '../../src/wasm/engineAdapter';
import { DEFAULT_LINEAR_TOLERANCES } from '../../src/schemas/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const wasmPath = path.resolve(__dirname, '../../src/wasm/generated/proofmath_engine.wasm');
const wasmModuleArg = {
  locateFile: (p: string) => (p.endsWith('.wasm') ? wasmPath : p),
};

describe('WASM C17 Engine Integration (PRD Section 14.1 Fixtures)', () => {
  const adapter = new WasmEngineAdapter();

  beforeAll(async () => {
    const info = await adapter.init(wasmModuleArg);
    expect(info.ready).toBe(true);
    expect(info.capabilities?.supported).toBe(true);
  });

  it('computes vector dot product [1,2,3] . [4,5,6] = 32', () => {
    const out = adapter.execute(
      'vector.dot',
      { kind: 'vector-pair', a: [1, 2, 3], b: [4, 5, 6] },
      {}
    );
    expect(out.status).toBe(0);
    expect(out.verification.state).toBe('VERIFIED');
    expect(out.result).toEqual({ kind: 'scalar', value: 32 });
  });

  it('computes vector norm [3,4] = 5', () => {
    const out = adapter.execute('vector.norm', { kind: 'vector-single', a: [3, 4] }, {});
    expect(out.status).toBe(0);
    expect(out.verification.state).toBe('VERIFIED');
    expect(out.result).toEqual({ kind: 'scalar', value: 5 });
  });

  it('rejects vector mismatch length 2 vs 3', () => {
    const out = adapter.execute(
      'vector.add',
      { kind: 'vector-pair', a: [1, 2], b: [3, 4, 5] },
      {}
    );
    expect(out.status).toBe(3);
    expect(out.verification.state).toBe('FAILED');
  });

  it('computes matrix multiplication [[1,2],[3,4]] x [[5,6],[7,8]]', () => {
    const out = adapter.execute(
      'matrix.multiply',
      {
        kind: 'matrix-pair',
        aRows: 2,
        aCols: 2,
        a: [1, 2, 3, 4],
        bRows: 2,
        bCols: 2,
        b: [5, 6, 7, 8],
      },
      {}
    );
    expect(out.status).toBe(0);
    expect(out.result).toEqual({
      kind: 'matrix',
      rows: 2,
      cols: 2,
      values: [19, 22, 43, 50],
    });
  });

  it('computes matrix transpose [[1,2,3],[4,5,6]]', () => {
    const out = adapter.execute(
      'matrix.transpose',
      { kind: 'matrix-single', rows: 2, cols: 3, a: [1, 2, 3, 4, 5, 6] },
      {}
    );
    expect(out.status).toBe(0);
    expect(out.result).toEqual({
      kind: 'matrix',
      rows: 3,
      cols: 2,
      values: [1, 4, 2, 5, 3, 6],
    });
  });

  it('solves linear system A=[[2,1],[1,3]], b=[5,6] with residual verification', () => {
    const out = adapter.execute(
      'linear.solve',
      { kind: 'linear-system', n: 2, a: [2, 1, 1, 3], b: [5, 6] },
      { tolerances: DEFAULT_LINEAR_TOLERANCES }
    );
    expect(out.status).toBe(0);
    expect(out.verification.state).toBe('VERIFIED');
    expect(out.result?.kind).toBe('linear-solution');
    if (out.result?.kind === 'linear-solution') {
      expect(out.result.x[0]).toBeCloseTo(1.8, 12);
      expect(out.result.x[1]).toBeCloseTo(1.4, 12);
    }
    expect(out.verification.linearEvidence?.residualPassed).toBe(true);
  });

  it('rejects singular linear system A=[[1,2],[2,4]] without VERIFIED state', () => {
    const out = adapter.execute(
      'linear.solve',
      { kind: 'linear-system', n: 2, a: [1, 2, 2, 4], b: [3, 6] },
      { tolerances: DEFAULT_LINEAR_TOLERANCES }
    );
    expect(out.status).toBe(6);
    expect(out.verification.state).toBe('FAILED');
    expect(out.result).toBeNull();
  });

  it('computes descriptive statistics [2,4,4,4,5,5,7,9] and singleton [7]', () => {
    const eight = adapter.execute(
      'stats.describe',
      { kind: 'statistics', values: [2, 4, 4, 4, 5, 5, 7, 9] },
      {}
    );
    expect(eight.status).toBe(0);
    expect(eight.verification.state).toBe('VERIFIED');
    if (eight.result?.kind === 'statistics') {
      expect(eight.result.count).toBe(8);
      expect(eight.result.min).toBe(2);
      expect(eight.result.max).toBe(9);
      expect(eight.result.mean).toBe(5);
      expect(eight.result.median).toBe(4.5);
      expect(eight.result.popVariance).toBe(4);
      expect(eight.result.sampleVariance).toBeCloseTo(32 / 7, 10);
      expect(eight.result.sampleDefined).toBe(true);
    }

    const single = adapter.execute(
      'stats.describe',
      { kind: 'statistics', values: [7] },
      {}
    );
    expect(single.status).toBe(0);
    expect(single.verification.state).toBe('WARNING');
    if (single.result?.kind === 'statistics') {
      expect(single.result.sampleDefined).toBe(false);
      expect(single.result.sampleVariance).toBeNull();
    }
  });
});
