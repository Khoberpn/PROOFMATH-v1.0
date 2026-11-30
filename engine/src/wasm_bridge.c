#include "proofmath/proofmath.h"
#include <stdlib.h>
#include <string.h>

/* Thin WebAssembly ABI bridge executed inside a dedicated single-threaded Web Worker. */

static pm_status_t g_last_status = PM_OK;
static pm_verification_state_t g_last_state = PM_STATE_NOT_APPLICABLE;
static pm_error_detail_t g_last_error;
static pm_numeric_capabilities_t g_last_cap;
static double g_last_scalar = 0.0;
static pm_linear_report_t g_last_linear_report;
static pm_statistics_result_t g_last_stats_result;

static void reset_bridge_state(void) {
    g_last_status = PM_OK;
    g_last_state = PM_STATE_FAILED;
    memset(&g_last_error, 0, sizeof(g_last_error));
    g_last_error.row = -1;
    g_last_error.col = -1;
    g_last_error.index = -1;
    g_last_scalar = 0.0;
    memset(&g_last_linear_report, 0, sizeof(g_last_linear_report));
    g_last_linear_report.state = PM_STATE_FAILED;
    memset(&g_last_stats_result, 0, sizeof(g_last_stats_result));
    g_last_stats_result.state = PM_STATE_FAILED;
}

void *pm_wasm_alloc_bytes(size_t bytes) {
    if (bytes == 0u) {
        return NULL;
    }
    return malloc(bytes);
}

void pm_wasm_free(void *ptr) {
    free(ptr);
}

const char *pm_wasm_engine_version(void) {
    return pm_engine_version();
}

const char *pm_wasm_engine_build_id(void) {
    return pm_engine_build_id();
}

const char *pm_wasm_build_target(void) {
    return pm_build_target();
}

int pm_wasm_check_capabilities(void) {
    g_last_status = pm_check_numeric_capabilities(&g_last_cap);
    return (int)g_last_status;
}

int pm_wasm_cap_supported(void) { return g_last_cap.supported; }
int pm_wasm_cap_radix(void) { return g_last_cap.radix; }
int pm_wasm_cap_mant_dig(void) { return g_last_cap.mant_dig; }
int pm_wasm_cap_max_exp(void) { return g_last_cap.max_exp; }
int pm_wasm_cap_min_exp(void) { return g_last_cap.min_exp; }
int pm_wasm_cap_sizeof_double(void) { return (int)g_last_cap.sizeof_double; }

int pm_wasm_vector_add(const double *a, size_t len_a, const double *b, size_t len_b, double *out, size_t out_cap) {
    reset_bridge_state();
    g_last_status = pm_vector_add(a, len_a, b, len_b, out, out_cap, &g_last_state, &g_last_error);
    return (int)g_last_status;
}

int pm_wasm_vector_subtract(const double *a, size_t len_a, const double *b, size_t len_b, double *out, size_t out_cap) {
    reset_bridge_state();
    g_last_status = pm_vector_subtract(a, len_a, b, len_b, out, out_cap, &g_last_state, &g_last_error);
    return (int)g_last_status;
}

int pm_wasm_vector_dot(const double *a, size_t len_a, const double *b, size_t len_b) {
    reset_bridge_state();
    g_last_status = pm_vector_dot(a, len_a, b, len_b, &g_last_scalar, &g_last_state, &g_last_error);
    return (int)g_last_status;
}

int pm_wasm_vector_norm(const double *a, size_t len_a) {
    reset_bridge_state();
    g_last_status = pm_vector_norm(a, len_a, &g_last_scalar, &g_last_state, &g_last_error);
    return (int)g_last_status;
}

int pm_wasm_matrix_add(
    const double *a, size_t a_rows, size_t a_cols,
    const double *b, size_t b_rows, size_t b_cols,
    double *out, size_t out_cap
) {
    reset_bridge_state();
    g_last_status = pm_matrix_add(a, a_rows, a_cols, b, b_rows, b_cols, out, out_cap, &g_last_state, &g_last_error);
    return (int)g_last_status;
}

int pm_wasm_matrix_subtract(
    const double *a, size_t a_rows, size_t a_cols,
    const double *b, size_t b_rows, size_t b_cols,
    double *out, size_t out_cap
) {
    reset_bridge_state();
    g_last_status = pm_matrix_subtract(a, a_rows, a_cols, b, b_rows, b_cols, out, out_cap, &g_last_state, &g_last_error);
    return (int)g_last_status;
}

int pm_wasm_matrix_multiply(
    const double *a, size_t a_rows, size_t a_cols,
    const double *b, size_t b_rows, size_t b_cols,
    double *out, size_t out_cap
) {
    reset_bridge_state();
    g_last_status = pm_matrix_multiply(a, a_rows, a_cols, b, b_rows, b_cols, out, out_cap, &g_last_state, &g_last_error);
    return (int)g_last_status;
}

int pm_wasm_matrix_transpose(
    const double *a, size_t rows, size_t cols,
    double *out, size_t out_cap
) {
    reset_bridge_state();
    g_last_status = pm_matrix_transpose(a, rows, cols, out, out_cap, &g_last_state, &g_last_error);
    return (int)g_last_status;
}

int pm_wasm_solve_linear_system(
    const double *a, size_t a_rows, size_t a_cols,
    const double *b, size_t b_len,
    double abs_pivot_tol, double rel_pivot_tol,
    double abs_res_tol, double rel_res_tol,
    double *out_x, size_t out_x_cap,
    double *out_residual, size_t out_residual_cap
) {
    pm_linear_tolerances_t tol;
    reset_bridge_state();
    tol.abs_pivot_tol = abs_pivot_tol;
    tol.rel_pivot_tol = rel_pivot_tol;
    tol.abs_res_tol = abs_res_tol;
    tol.rel_res_tol = rel_res_tol;
    g_last_status = pm_solve_linear_system(
        a, a_rows, a_cols, b, b_len, &tol,
        out_x, out_x_cap, out_residual, out_residual_cap,
        &g_last_linear_report, &g_last_error
    );
    g_last_state = g_last_linear_report.state;
    return (int)g_last_status;
}

int pm_wasm_compute_statistics(const double *values, size_t len) {
    reset_bridge_state();
    g_last_status = pm_compute_statistics(values, len, &g_last_stats_result, &g_last_error);
    g_last_state = g_last_stats_result.state;
    return (int)g_last_status;
}

int pm_wasm_last_status(void) { return (int)g_last_status; }
int pm_wasm_last_verification_state(void) { return (int)g_last_state; }
const char *pm_wasm_last_error_message(void) { return g_last_error.message; }
int pm_wasm_last_error_row(void) { return g_last_error.row; }
int pm_wasm_last_error_col(void) { return g_last_error.col; }
int pm_wasm_last_error_index(void) { return g_last_error.index; }
double pm_wasm_last_scalar(void) { return g_last_scalar; }

double pm_wasm_solver_norm_r_inf(void) { return g_last_linear_report.norm_r_inf; }
double pm_wasm_solver_norm_a_inf(void) { return g_last_linear_report.norm_a_inf; }
double pm_wasm_solver_norm_x_inf(void) { return g_last_linear_report.norm_x_inf; }
double pm_wasm_solver_norm_b_inf(void) { return g_last_linear_report.norm_b_inf; }
double pm_wasm_solver_backward_error(void) { return g_last_linear_report.backward_error; }
int pm_wasm_solver_backward_error_defined(void) { return g_last_linear_report.backward_error_defined; }
double pm_wasm_solver_residual_threshold(void) { return g_last_linear_report.residual_threshold; }
int pm_wasm_solver_residual_passed(void) { return g_last_linear_report.residual_passed; }
int pm_wasm_solver_near_singular(void) { return g_last_linear_report.near_singular; }
double pm_wasm_solver_min_pivot_abs(void) { return g_last_linear_report.min_pivot_abs; }
const char *pm_wasm_solver_warning_message(void) { return g_last_linear_report.warning_message; }

int pm_wasm_stats_count(void) { return (int)g_last_stats_result.count; }
double pm_wasm_stats_min(void) { return g_last_stats_result.min; }
double pm_wasm_stats_max(void) { return g_last_stats_result.max; }
double pm_wasm_stats_mean(void) { return g_last_stats_result.mean; }
double pm_wasm_stats_median(void) { return g_last_stats_result.median; }
double pm_wasm_stats_pop_variance(void) { return g_last_stats_result.pop_variance; }
double pm_wasm_stats_pop_stddev(void) { return g_last_stats_result.pop_stddev; }
double pm_wasm_stats_sample_variance(void) { return g_last_stats_result.sample_variance; }
double pm_wasm_stats_sample_stddev(void) { return g_last_stats_result.sample_stddev; }
int pm_wasm_stats_sample_defined(void) { return g_last_stats_result.sample_defined; }
const char *pm_wasm_stats_warning_message(void) { return g_last_stats_result.warning_message; }
