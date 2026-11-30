import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import createProofmathModule from '../../src/wasm/generated/proofmath_engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const NATIVE_CLI = path.join(ROOT, 'build', 'Debug', 'proofmath_cli_runner.exe');
const NATIVE_CLI_RELEASE = path.join(ROOT, 'build', 'Release', 'proofmath_cli_runner.exe');
const NATIVE_CLI_UNIX = path.join(ROOT, 'build', 'proofmath_cli_runner');

function findNativeCli() {
  for (const candidate of [NATIVE_CLI, NATIVE_CLI_RELEASE, NATIVE_CLI_UNIX]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Native CLI runner binary not found. Build native C17 target first.');
}

function assertClose(a, b, tol = 1e-12, label = '') {
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a - b) > tol + tol * Math.abs(b)) {
    throw new Error(`Parity mismatch ${label}: native=${a} wasm=${b}`);
  }
}

async function main() {
  const cli = findNativeCli();
  const mod = await createProofmathModule();
  if (mod._pm_wasm_check_capabilities() !== 0) {
    throw new Error('WASM binary64 capabilities check failed.');
  }

  const fixturesDir = path.join(ROOT, 'fixtures');
  const fixtureFiles = [
    ...fs.readdirSync(path.join(fixturesDir, 'valid')).filter((f) => f.endsWith('.json')).map((f) => path.join(fixturesDir, 'valid', f)),
    ...fs.readdirSync(path.join(fixturesDir, 'invalid')).filter((f) => f.endsWith('.json')).map((f) => path.join(fixturesDir, 'invalid', f)),
  ];

  let checked = 0;
  for (const file of fixtureFiles) {
    const fix = JSON.parse(fs.readFileSync(file, 'utf8'));
    const op = fix.operationId;
    let stdinPayload = '';

    if (op === 'vector.dot' || op === 'vector.add' || op === 'vector.subtract') {
      const a = fix.input.a;
      const b = fix.input.b;
      stdinPayload = `${op} ${a.length} ${b.length} ${a.join(' ')} ${b.join(' ')}\n`;
      const nativeOut = JSON.parse(execFileSync(cli, { input: stdinPayload, encoding: 'utf8' }));

      const ptrA = mod._pm_wasm_alloc_bytes(a.length * 8);
      const ptrB = mod._pm_wasm_alloc_bytes(b.length * 8);
      mod.HEAPF64.set(a.map(Number), ptrA >> 3);
      mod.HEAPF64.set(b.map(Number), ptrB >> 3);
      let wasmStatus;
      if (op === 'vector.dot') {
        wasmStatus = mod._pm_wasm_vector_dot(ptrA, a.length, ptrB, b.length);
      } else {
        const ptrOut = mod._pm_wasm_alloc_bytes(a.length * 8);
        wasmStatus = op === 'vector.add'
          ? mod._pm_wasm_vector_add(ptrA, a.length, ptrB, b.length, ptrOut, a.length)
          : mod._pm_wasm_vector_subtract(ptrA, a.length, ptrB, b.length, ptrOut, a.length);
        mod._pm_wasm_free(ptrOut);
      }
      const wasmState = mod._pm_wasm_last_verification_state();
      if (wasmStatus !== nativeOut.status || wasmState !== nativeOut.state) {
        throw new Error(`Status/state parity failed for ${fix.name}: native=${JSON.stringify(nativeOut)} wasm=${wasmStatus}/${wasmState}`);
      }
      if (wasmStatus === 0 && op === 'vector.dot') {
        assertClose(nativeOut.scalar, mod._pm_wasm_last_scalar(), 1e-12, fix.name);
      }
      mod._pm_wasm_free(ptrA);
      mod._pm_wasm_free(ptrB);
      checked++;
    } else if (op === 'vector.norm') {
      const a = fix.input.a.map((v) => (v === 'NaN' ? NaN : Number(v)));
      stdinPayload = `${op} ${a.length} ${fix.input.a.join(' ')}\n`;
      const nativeOut = JSON.parse(execFileSync(cli, { input: stdinPayload, encoding: 'utf8' }));

      const ptrA = mod._pm_wasm_alloc_bytes(a.length * 8);
      mod.HEAPF64.set(a, ptrA >> 3);
      const wasmStatus = mod._pm_wasm_vector_norm(ptrA, a.length);
      const wasmState = mod._pm_wasm_last_verification_state();
      if (wasmStatus !== nativeOut.status || wasmState !== nativeOut.state) {
        throw new Error(`Status/state parity failed for ${fix.name}`);
      }
      if (wasmStatus === 0) {
        assertClose(nativeOut.scalar, mod._pm_wasm_last_scalar(), 1e-12, fix.name);
      }
      mod._pm_wasm_free(ptrA);
      checked++;
    } else if (op === 'matrix.multiply') {
      const { aRows, aCols, a, bRows, bCols, b } = fix.input;
      stdinPayload = `${op} ${aRows} ${aCols} ${bRows} ${bCols} ${a.join(' ')} ${b.join(' ')}\n`;
      const nativeOut = JSON.parse(execFileSync(cli, { input: stdinPayload, encoding: 'utf8' }));
      const ptrA = mod._pm_wasm_alloc_bytes(a.length * 8);
      const ptrB = mod._pm_wasm_alloc_bytes(b.length * 8);
      const ptrOut = mod._pm_wasm_alloc_bytes(aRows * bCols * 8);
      mod.HEAPF64.set(a, ptrA >> 3);
      mod.HEAPF64.set(b, ptrB >> 3);
      const wasmStatus = mod._pm_wasm_matrix_multiply(ptrA, aRows, aCols, ptrB, bRows, bCols, ptrOut, aRows * bCols);
      const wasmVals = Array.from(mod.HEAPF64.subarray(ptrOut >> 3, (ptrOut >> 3) + aRows * bCols));
      if (wasmStatus !== nativeOut.status) throw new Error(`Status mismatch ${fix.name}`);
      for (let i = 0; i < wasmVals.length; i++) {
        assertClose(nativeOut.values[i], wasmVals[i], 1e-12, `${fix.name}[${i}]`);
      }
      mod._pm_wasm_free(ptrA);
      mod._pm_wasm_free(ptrB);
      mod._pm_wasm_free(ptrOut);
      checked++;
    } else if (op === 'matrix.transpose') {
      const { rows, cols, a } = fix.input;
      stdinPayload = `${op} ${rows} ${cols} ${a.join(' ')}\n`;
      const nativeOut = JSON.parse(execFileSync(cli, { input: stdinPayload, encoding: 'utf8' }));
      const ptrA = mod._pm_wasm_alloc_bytes(a.length * 8);
      const ptrOut = mod._pm_wasm_alloc_bytes(a.length * 8);
      mod.HEAPF64.set(a, ptrA >> 3);
      const wasmStatus = mod._pm_wasm_matrix_transpose(ptrA, rows, cols, ptrOut, a.length);
      const wasmVals = Array.from(mod.HEAPF64.subarray(ptrOut >> 3, (ptrOut >> 3) + a.length));
      if (wasmStatus !== nativeOut.status) throw new Error(`Status mismatch ${fix.name}`);
      for (let i = 0; i < wasmVals.length; i++) {
        assertClose(nativeOut.values[i], wasmVals[i], 1e-12, `${fix.name}[${i}]`);
      }
      mod._pm_wasm_free(ptrA);
      mod._pm_wasm_free(ptrOut);
      checked++;
    } else if (op === 'linear.solve') {
      const { n, a, b } = fix.input;
      stdinPayload = `${op} ${n} ${a.join(' ')} ${b.join(' ')}\n`;
      const nativeOut = JSON.parse(execFileSync(cli, { input: stdinPayload, encoding: 'utf8' }));
      const ptrA = mod._pm_wasm_alloc_bytes(a.length * 8);
      const ptrB = mod._pm_wasm_alloc_bytes(n * 8);
      const ptrX = mod._pm_wasm_alloc_bytes(n * 8);
      const ptrR = mod._pm_wasm_alloc_bytes(n * 8);
      mod.HEAPF64.set(a, ptrA >> 3);
      mod.HEAPF64.set(b, ptrB >> 3);
      const wasmStatus = mod._pm_wasm_solve_linear_system(ptrA, n, n, ptrB, n, 1e-14, 1e-12, 1e-12, 1e-10, ptrX, n, ptrR, n);
      const wasmState = mod._pm_wasm_last_verification_state();
      if (wasmStatus !== nativeOut.status || wasmState !== nativeOut.state) {
        throw new Error(`Status/state mismatch ${fix.name}`);
      }
      if (wasmStatus === 0) {
        const wasmX = Array.from(mod.HEAPF64.subarray(ptrX >> 3, (ptrX >> 3) + n));
        for (let i = 0; i < n; i++) {
          assertClose(nativeOut.x[i], wasmX[i], 1e-12, `${fix.name} x[${i}]`);
        }
      }
      mod._pm_wasm_free(ptrA);
      mod._pm_wasm_free(ptrB);
      mod._pm_wasm_free(ptrX);
      mod._pm_wasm_free(ptrR);
      checked++;
    } else if (op === 'stats.describe') {
      const vals = fix.input.values;
      stdinPayload = `${op} ${vals.length} ${vals.join(' ')}\n`;
      const nativeOut = JSON.parse(execFileSync(cli, { input: stdinPayload, encoding: 'utf8' }));
      const ptrV = mod._pm_wasm_alloc_bytes(vals.length * 8);
      mod.HEAPF64.set(vals, ptrV >> 3);
      const wasmStatus = mod._pm_wasm_compute_statistics(ptrV, vals.length);
      const wasmState = mod._pm_wasm_last_verification_state();
      if (wasmStatus !== nativeOut.status || wasmState !== nativeOut.state) {
        throw new Error(`Status/state mismatch ${fix.name}`);
      }
      assertClose(nativeOut.mean, mod._pm_wasm_stats_mean(), 1e-12, `${fix.name} mean`);
      assertClose(nativeOut.median, mod._pm_wasm_stats_median(), 1e-12, `${fix.name} median`);
      assertClose(nativeOut.popVar, mod._pm_wasm_stats_pop_variance(), 1e-12, `${fix.name} popVar`);
      if (nativeOut.sampleDefined) {
        assertClose(nativeOut.sampleVar, mod._pm_wasm_stats_sample_variance(), 1e-12, `${fix.name} sampleVar`);
      }
      mod._pm_wasm_free(ptrV);
      checked++;
    }
  }

  console.log(`Native/WASM parity verified across ${checked} fixtures.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
