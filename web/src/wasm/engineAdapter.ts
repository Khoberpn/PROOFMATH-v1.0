import createProofmathModule, { ProofmathWasmModule } from './generated/proofmath_engine.js';
import {
  DEFAULT_LINEAR_TOLERANCES,
  EngineInfo,
  NormalizedInput,
  NumericCapabilities,
  OperationId,
  RunParameters,
  RunResult,
  VerificationCheckItem,
  VerificationReport,
  VerificationState,
} from '../schemas/types';

export interface EngineComputeOutput {
  status: number;
  result: RunResult | null;
  verification: VerificationReport;
  errorMessage: string | null;
  errorRow: number;
  errorCol: number;
  errorIndex: number;
}

function mapVerificationState(code: number): VerificationState {
  switch (code) {
    case 0:
      return 'VERIFIED';
    case 1:
      return 'WARNING';
    case 2:
      return 'FAILED';
    default:
      return 'NOT_APPLICABLE';
  }
}

export class WasmEngineAdapter {
  private mod: ProofmathWasmModule | null = null;
  private info: EngineInfo = {
    ready: false,
    error: null,
    engineVersion: '1.0.0',
    engineBuildId: 'unloaded',
    target: 'wasm',
    capabilities: null,
  };

  async init(moduleArg?: Record<string, unknown>): Promise<EngineInfo> {
    if (this.mod && this.info.ready) {
      return this.info;
    }
    const mod = await createProofmathModule(moduleArg);
    this.mod = mod;

    const capStatus = mod._pm_wasm_check_capabilities();
    const supported = mod._pm_wasm_cap_supported() === 1;
    const cap: NumericCapabilities = {
      supported,
      radix: mod._pm_wasm_cap_radix(),
      mantDig: mod._pm_wasm_cap_mant_dig(),
      maxExp: mod._pm_wasm_cap_max_exp(),
      minExp: mod._pm_wasm_cap_min_exp(),
      sizeofDouble: mod._pm_wasm_cap_sizeof_double(),
      summary: supported
        ? `IEEE 754 binary64 compatible (radix=${mod._pm_wasm_cap_radix()}, mant_dig=${mod._pm_wasm_cap_mant_dig()}, max_exp=${mod._pm_wasm_cap_max_exp()}, min_exp=${mod._pm_wasm_cap_min_exp()}, sizeof(double)=${mod._pm_wasm_cap_sizeof_double()})`
        : 'Unsupported floating-point environment detected by C17 <float.h> check.',
    };

    const version = mod.UTF8ToString(mod._pm_wasm_engine_version());
    const buildId = mod.UTF8ToString(mod._pm_wasm_engine_build_id());
    const targetRaw = mod.UTF8ToString(mod._pm_wasm_build_target());

    this.info = {
      ready: capStatus === 0 && supported,
      error: capStatus === 0 && supported ? null : cap.summary,
      engineVersion: version,
      engineBuildId: buildId,
      target: targetRaw === 'native' ? 'native' : 'wasm',
      capabilities: cap,
    };

    return this.info;
  }

  getInfo(): EngineInfo {
    return this.info;
  }

  execute(
    operationId: OperationId,
    input: NormalizedInput,
    parameters: RunParameters
  ): EngineComputeOutput {
    if (!this.mod || !this.info.ready) {
      throw new Error(this.info.error ?? 'WASM numerical engine is not initialized.');
    }
    const mod = this.mod;
    const ptrs: number[] = [];

    const allocDoubles = (count: number): number => {
      const ptr = mod._pm_wasm_alloc_bytes(count * 8);
      if (!ptr) {
        throw new Error('WASM heap allocation failed.');
      }
      ptrs.push(ptr);
      return ptr;
    };

    const writeDoubles = (ptr: number, values: number[]): void => {
      const offset = ptr >> 3;
      mod.HEAPF64.set(values, offset);
    };

    const readDoubles = (ptr: number, len: number): number[] => {
      const offset = ptr >> 3;
      return Array.from(mod.HEAPF64.subarray(offset, offset + len));
    };

    try {
      let status = 0;
      let result: RunResult | null = null;
      let verification: VerificationReport;

      if (
        (operationId === 'vector.add' || operationId === 'vector.subtract') &&
        input.kind === 'vector-pair'
      ) {
        const ptrA = allocDoubles(input.a.length);
        const ptrB = allocDoubles(input.b.length);
        const ptrOut = allocDoubles(input.a.length);
        writeDoubles(ptrA, input.a);
        writeDoubles(ptrB, input.b);

        status =
          operationId === 'vector.add'
            ? mod._pm_wasm_vector_add(ptrA, input.a.length, ptrB, input.b.length, ptrOut, input.a.length)
            : mod._pm_wasm_vector_subtract(ptrA, input.a.length, ptrB, input.b.length, ptrOut, input.a.length);

        const state = mapVerificationState(mod._pm_wasm_last_verification_state());
        if (status === 0) {
          result = { kind: 'vector', values: readDoubles(ptrOut, input.a.length) };
        }
        verification = this.buildBasicVerification(operationId, status, state);
      } else if (operationId === 'vector.dot' && input.kind === 'vector-pair') {
        const ptrA = allocDoubles(input.a.length);
        const ptrB = allocDoubles(input.b.length);
        writeDoubles(ptrA, input.a);
        writeDoubles(ptrB, input.b);

        status = mod._pm_wasm_vector_dot(ptrA, input.a.length, ptrB, input.b.length);
        const state = mapVerificationState(mod._pm_wasm_last_verification_state());
        if (status === 0) {
          result = { kind: 'scalar', value: mod._pm_wasm_last_scalar() };
        }
        verification = this.buildBasicVerification(operationId, status, state);
      } else if (operationId === 'vector.norm' && input.kind === 'vector-single') {
        const ptrA = allocDoubles(input.a.length);
        writeDoubles(ptrA, input.a);

        status = mod._pm_wasm_vector_norm(ptrA, input.a.length);
        const state = mapVerificationState(mod._pm_wasm_last_verification_state());
        if (status === 0) {
          result = { kind: 'scalar', value: mod._pm_wasm_last_scalar() };
        }
        verification = this.buildBasicVerification(operationId, status, state);
      } else if (
        (operationId === 'matrix.add' ||
          operationId === 'matrix.subtract' ||
          operationId === 'matrix.multiply') &&
        input.kind === 'matrix-pair'
      ) {
        const outRows = input.aRows;
        const outCols = operationId === 'matrix.multiply' ? input.bCols : input.aCols;
        const outLen = Math.max(1, outRows * outCols);

        const ptrA = allocDoubles(input.a.length);
        const ptrB = allocDoubles(input.b.length);
        const ptrOut = allocDoubles(outLen);
        writeDoubles(ptrA, input.a);
        writeDoubles(ptrB, input.b);

        if (operationId === 'matrix.add') {
          status = mod._pm_wasm_matrix_add(
            ptrA, input.aRows, input.aCols,
            ptrB, input.bRows, input.bCols,
            ptrOut, outLen
          );
        } else if (operationId === 'matrix.subtract') {
          status = mod._pm_wasm_matrix_subtract(
            ptrA, input.aRows, input.aCols,
            ptrB, input.bRows, input.bCols,
            ptrOut, outLen
          );
        } else {
          status = mod._pm_wasm_matrix_multiply(
            ptrA, input.aRows, input.aCols,
            ptrB, input.bRows, input.bCols,
            ptrOut, outLen
          );
        }

        const state = mapVerificationState(mod._pm_wasm_last_verification_state());
        if (status === 0) {
          result = {
            kind: 'matrix',
            rows: outRows,
            cols: outCols,
            values: readDoubles(ptrOut, outLen),
          };
        }
        verification = this.buildBasicVerification(operationId, status, state);
      } else if (operationId === 'matrix.transpose' && input.kind === 'matrix-single') {
        const ptrA = allocDoubles(input.a.length);
        const ptrOut = allocDoubles(input.a.length);
        writeDoubles(ptrA, input.a);

        status = mod._pm_wasm_matrix_transpose(ptrA, input.rows, input.cols, ptrOut, input.a.length);
        const state = mapVerificationState(mod._pm_wasm_last_verification_state());
        if (status === 0) {
          result = {
            kind: 'matrix',
            rows: input.cols,
            cols: input.rows,
            values: readDoubles(ptrOut, input.a.length),
          };
        }
        verification = this.buildBasicVerification(operationId, status, state);
      } else if (operationId === 'linear.solve' && input.kind === 'linear-system') {
        const tol = parameters.tolerances ?? DEFAULT_LINEAR_TOLERANCES;
        const ptrA = allocDoubles(input.a.length);
        const ptrB = allocDoubles(input.b.length);
        const ptrX = allocDoubles(input.n);
        const ptrR = allocDoubles(input.n);
        writeDoubles(ptrA, input.a);
        writeDoubles(ptrB, input.b);

        status = mod._pm_wasm_solve_linear_system(
          ptrA,
          input.n,
          input.n,
          ptrB,
          input.b.length,
          tol.absPivotTol,
          tol.relPivotTol,
          tol.absResTol,
          tol.relResTol,
          ptrX,
          input.n,
          ptrR,
          input.n
        );

        const state = mapVerificationState(mod._pm_wasm_last_verification_state());
        const normRInf = mod._pm_wasm_solver_norm_r_inf();
        const normAInf = mod._pm_wasm_solver_norm_a_inf();
        const normXInf = mod._pm_wasm_solver_norm_x_inf();
        const normBInf = mod._pm_wasm_solver_norm_b_inf();
        const bwDefined = mod._pm_wasm_solver_backward_error_defined() === 1;
        const bwError = bwDefined ? mod._pm_wasm_solver_backward_error() : null;
        const resThreshold = mod._pm_wasm_solver_residual_threshold();
        const resPassed = mod._pm_wasm_solver_residual_passed() === 1;
        const nearSingular = mod._pm_wasm_solver_near_singular() === 1;
        const minPivotAbs = mod._pm_wasm_solver_min_pivot_abs();
        const warnMsg = mod.UTF8ToString(mod._pm_wasm_solver_warning_message());

        if (status === 0) {
          result = {
            kind: 'linear-solution',
            x: readDoubles(ptrX, input.n),
            residual: readDoubles(ptrR, input.n),
          };
        }

        const warnings: string[] = [];
        if (warnMsg) warnings.push(warnMsg);

        const checks: VerificationCheckItem[] = [
          {
            name: 'Input validation & dimension check',
            passed: status !== 2 && status !== 3 && status !== 4 && status !== 7,
            state: status === 2 || status === 3 || status === 4 || status === 7 ? 'FAILED' : 'VERIFIED',
            detail: `Square system ${input.n}×${input.n} with finite entries and valid tolerances.`,
          },
          {
            name: 'Partial-pivoting stability check',
            passed: status === 0 && !nearSingular,
            state: status !== 0 ? 'FAILED' : nearSingular ? 'WARNING' : 'VERIFIED',
            detail:
              status !== 0
                ? warnMsg || 'Zero pivot encountered (singular matrix).'
                : nearSingular
                  ? `Near-singular pivot encountered (min |pivot| = ${minPivotAbs.toExponential(3)}).`
                  : `All pivots exceeded threshold (min |pivot| = ${minPivotAbs.toExponential(3)}).`,
          },
          {
            name: 'Independent residual check (r = b - Ax)',
            passed: status === 0 && resPassed,
            state: status !== 0 ? 'FAILED' : resPassed ? 'VERIFIED' : 'WARNING',
            detail:
              status !== 0
                ? 'Residual check did not run because solve failed.'
                : `||r||∞ = ${normRInf.toExponential(3)} (threshold ${resThreshold.toExponential(3)}).`,
          },
        ];

        verification = {
          state,
          summary:
            state === 'VERIFIED'
              ? 'All input, pivot stability, and residual verification checks passed within configured tolerances.'
              : state === 'WARNING'
                ? warnMsg || 'Solution computed with numerical warnings.'
                : mod.UTF8ToString(mod._pm_wasm_last_error_message()) || 'Linear system solve failed.',
          warnings,
          checks,
          linearEvidence: {
            dimension: input.n,
            absPivotTol: tol.absPivotTol,
            relPivotTol: tol.relPivotTol,
            absResTol: tol.absResTol,
            relResTol: tol.relResTol,
            normRInf,
            normAInf,
            normXInf,
            normBInf,
            backwardError: bwError,
            backwardErrorDefined: bwDefined,
            residualThreshold: resThreshold,
            residualPassed: resPassed,
            nearSingular,
            minPivotAbs,
          },
        };
      } else if (operationId === 'stats.describe' && input.kind === 'statistics') {
        const ptrVals = allocDoubles(input.values.length);
        writeDoubles(ptrVals, input.values);

        status = mod._pm_wasm_compute_statistics(ptrVals, input.values.length);
        const state = mapVerificationState(mod._pm_wasm_last_verification_state());
        const sampleDefined = mod._pm_wasm_stats_sample_defined() === 1;
        const warnMsg = mod.UTF8ToString(mod._pm_wasm_stats_warning_message());

        if (status === 0) {
          result = {
            kind: 'statistics',
            count: mod._pm_wasm_stats_count(),
            min: mod._pm_wasm_stats_min(),
            max: mod._pm_wasm_stats_max(),
            mean: mod._pm_wasm_stats_mean(),
            median: mod._pm_wasm_stats_median(),
            popVariance: mod._pm_wasm_stats_pop_variance(),
            popStddev: mod._pm_wasm_stats_pop_stddev(),
            sampleVariance: sampleDefined ? mod._pm_wasm_stats_sample_variance() : null,
            sampleStddev: sampleDefined ? mod._pm_wasm_stats_sample_stddev() : null,
            sampleDefined,
          };
        }

        const warnings = warnMsg ? [warnMsg] : [];
        verification = {
          state,
          summary:
            state === 'VERIFIED'
              ? `Computed Welford descriptive statistics and non-mutating sorted median for n = ${input.values.length} finite values.`
              : state === 'WARNING'
                ? warnMsg
                : mod.UTF8ToString(mod._pm_wasm_last_error_message()) || 'Statistics computation failed.',
          warnings,
          checks: [
            {
              name: 'Dataset finiteness & range check',
              passed: status === 0,
              state: status === 0 ? 'VERIFIED' : 'FAILED',
              detail: `Checked ${input.values.length.toLocaleString()} values for finiteness.`,
            },
            {
              name: 'Sample variance definition check (n ≥ 2)',
              passed: status === 0 && sampleDefined,
              state: status !== 0 ? 'FAILED' : sampleDefined ? 'VERIFIED' : 'WARNING',
              detail: sampleDefined
                ? 'n ≥ 2: sample variance and sample standard deviation are defined.'
                : 'n < 2: sample variance and sample standard deviation are not defined.',
            },
          ],
        };
      } else {
        throw new Error(`Input kind "${input.kind}" does not match operation "${operationId}".`);
      }

      const errMessage = status === 0 ? null : mod.UTF8ToString(mod._pm_wasm_last_error_message());
      return {
        status,
        result,
        verification,
        errorMessage: errMessage,
        errorRow: mod._pm_wasm_last_error_row(),
        errorCol: mod._pm_wasm_last_error_col(),
        errorIndex: mod._pm_wasm_last_error_index(),
      };
    } finally {
      for (const ptr of ptrs) {
        mod._pm_wasm_free(ptr);
      }
    }
  }

  private buildBasicVerification(
    operationId: OperationId,
    status: number,
    state: VerificationState
  ): VerificationReport {
    const mod = this.mod!;
    const errMsg = status === 0 ? '' : mod.UTF8ToString(mod._pm_wasm_last_error_message());
    const ok = status === 0;
    return {
      state,
      summary: ok
        ? `Input shape, finite-value checks, and output finiteness passed for ${operationId}. (Not a formal mathematical proof.)`
        : errMsg || `Operation ${operationId} failed with engine status ${status}.`,
      warnings: [],
      checks: [
        {
          name: 'Input validation & finite binary64 check',
          passed: ok,
          state: ok ? 'VERIFIED' : 'FAILED',
          detail: ok ? 'All input dimensions and elements are valid and finite.' : errMsg,
        },
        {
          name: 'Output finiteness & shape invariant',
          passed: ok,
          state: ok ? 'VERIFIED' : 'FAILED',
          detail: ok ? 'All computed output values are finite and match expected dimensions.' : 'Output rejected or not produced.',
        },
        {
          name: 'Linear residual verification',
          passed: true,
          state: 'NOT_APPLICABLE',
          detail: 'Residual backward-error verification applies specifically to linear-system solving.',
        },
      ],
    };
  }
}
