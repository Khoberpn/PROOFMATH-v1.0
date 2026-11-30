export interface ProofmathWasmModule {
  HEAPF64: Float64Array;
  HEAPU8: Uint8Array;
  HEAP32: Int32Array;
  UTF8ToString(ptr: number): string;
  _pm_wasm_alloc_bytes(bytes: number): number;
  _pm_wasm_free(ptr: number): void;
  _pm_wasm_engine_version(): number;
  _pm_wasm_engine_build_id(): number;
  _pm_wasm_build_target(): number;
  _pm_wasm_check_capabilities(): number;
  _pm_wasm_cap_supported(): number;
  _pm_wasm_cap_radix(): number;
  _pm_wasm_cap_mant_dig(): number;
  _pm_wasm_cap_max_exp(): number;
  _pm_wasm_cap_min_exp(): number;
  _pm_wasm_cap_sizeof_double(): number;
  _pm_wasm_vector_add(a: number, lenA: number, b: number, lenB: number, out: number, outCap: number): number;
  _pm_wasm_vector_subtract(a: number, lenA: number, b: number, lenB: number, out: number, outCap: number): number;
  _pm_wasm_vector_dot(a: number, lenA: number, b: number, lenB: number): number;
  _pm_wasm_vector_norm(a: number, lenA: number): number;
  _pm_wasm_matrix_add(
    a: number, aRows: number, aCols: number,
    b: number, bRows: number, bCols: number,
    out: number, outCap: number
  ): number;
  _pm_wasm_matrix_subtract(
    a: number, aRows: number, aCols: number,
    b: number, bRows: number, bCols: number,
    out: number, outCap: number
  ): number;
  _pm_wasm_matrix_multiply(
    a: number, aRows: number, aCols: number,
    b: number, bRows: number, bCols: number,
    out: number, outCap: number
  ): number;
  _pm_wasm_matrix_transpose(
    a: number, rows: number, cols: number,
    out: number, outCap: number
  ): number;
  _pm_wasm_solve_linear_system(
    a: number, aRows: number, aCols: number,
    b: number, bLen: number,
    absPivotTol: number, relPivotTol: number,
    absResTol: number, relResTol: number,
    outX: number, outXCap: number,
    outResidual: number, outResidualCap: number
  ): number;
  _pm_wasm_compute_statistics(values: number, len: number): number;
  _pm_wasm_last_status(): number;
  _pm_wasm_last_verification_state(): number;
  _pm_wasm_last_error_message(): number;
  _pm_wasm_last_error_row(): number;
  _pm_wasm_last_error_col(): number;
  _pm_wasm_last_error_index(): number;
  _pm_wasm_last_scalar(): number;
  _pm_wasm_solver_norm_r_inf(): number;
  _pm_wasm_solver_norm_a_inf(): number;
  _pm_wasm_solver_norm_x_inf(): number;
  _pm_wasm_solver_norm_b_inf(): number;
  _pm_wasm_solver_backward_error(): number;
  _pm_wasm_solver_backward_error_defined(): number;
  _pm_wasm_solver_residual_threshold(): number;
  _pm_wasm_solver_residual_passed(): number;
  _pm_wasm_solver_near_singular(): number;
  _pm_wasm_solver_min_pivot_abs(): number;
  _pm_wasm_solver_warning_message(): number;
  _pm_wasm_stats_count(): number;
  _pm_wasm_stats_min(): number;
  _pm_wasm_stats_max(): number;
  _pm_wasm_stats_mean(): number;
  _pm_wasm_stats_median(): number;
  _pm_wasm_stats_pop_variance(): number;
  _pm_wasm_stats_pop_stddev(): number;
  _pm_wasm_stats_sample_variance(): number;
  _pm_wasm_stats_sample_stddev(): number;
  _pm_wasm_stats_sample_defined(): number;
  _pm_wasm_stats_warning_message(): number;
}

export default function createProofmathModule(
  moduleArg?: Record<string, unknown>
): Promise<ProofmathWasmModule>;
