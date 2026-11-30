import { describe, expect, it } from 'vitest';
import { canonicalizeJCS } from '../../src/schemas/jcs';
import {
  buildRunRecord,
  validateAndVerifyImportedRunRecord,
} from '../../src/schemas/runRecord';

describe('RFC 8785 JCS and Run Record Integrity', () => {
  it('canonicalizes object keys deterministically and normalizes -0', () => {
    const a = canonicalizeJCS({ b: -0, a: [3, 1, 2] });
    const b = canonicalizeJCS({ a: [3, 1, 2], b: 0 });
    expect(a).toBe('{"a":[3,1,2],"b":0}');
    expect(a).toBe(b);
  });

  it('rejects non-finite numbers in JCS', () => {
    expect(() => canonicalizeJCS({ x: NaN })).toThrow();
    expect(() => canonicalizeJCS({ x: Infinity })).toThrow();
  });

  it('exports and validates checksums, and detects tampered payloads', async () => {
    const record = await buildRunRecord({
      name: 'Integrity Test Run',
      engineVersion: '1.0.0',
      engineBuildId: 'c17-v1.0.0-wasm',
      target: 'wasm',
      runtimeInfo: 'vitest',
      operationId: 'vector.dot',
      input: { kind: 'vector-pair', a: [1, 2, 3], b: [4, 5, 6] },
      parameters: {},
      result: { kind: 'scalar', value: 32 },
      verification: {
        state: 'VERIFIED',
        summary: 'Verified',
        warnings: [],
        checks: [],
      },
    });

    const json = JSON.stringify(record);
    const validRes = await validateAndVerifyImportedRunRecord(json);
    expect(validRes.schemaValid).toBe(true);
    expect(validRes.integrityVerified).toBe(true);
    expect(validRes.computedHash).toBe(record.integrity.payloadHash);

    // Tamper result value without updating hash
    const tampered = JSON.parse(json);
    tampered.result.value = 33;
    const tamperedRes = await validateAndVerifyImportedRunRecord(JSON.stringify(tampered));
    expect(tamperedRes.schemaValid).toBe(true);
    expect(tamperedRes.integrityVerified).toBe(false);
    expect(tamperedRes.error).toContain('Integrity check failed');
  });

  it('rejects unsupported major schema version', async () => {
    const bad = JSON.stringify({
      format: 'proofmath-run',
      schemaVersion: '2.0',
    });
    const res = await validateAndVerifyImportedRunRecord(bad);
    expect(res.schemaValid).toBe(false);
    expect(res.error).toContain('Unsupported major schema version');
  });
});
