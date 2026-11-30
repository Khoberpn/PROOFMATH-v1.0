#ifndef PROOFMATH_H
#define PROOFMATH_H

#include <stddef.h>
#include "proofmath/version.h"

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Status codes returned by all PROOFMATH public C17 API functions.
 * No engine function calls exit() or terminates the host process.
 */
typedef enum pm_status {
    PM_OK = 0,
    PM_ERR_NULL_POINTER = 1,
    PM_ERR_INVALID_DIMENSION = 2,
    PM_ERR_DIMENSION_MISMATCH = 3,
    PM_ERR_NON_FINITE_INPUT = 4,
    PM_ERR_NON_FINITE_OUTPUT = 5,
    PM_ERR_SINGULAR_MATRIX = 6,
    PM_ERR_INVALID_TOLERANCE = 7,
    PM_ERR_ALLOCATION_FAILED = 8,
    PM_ERR_SIZE_OVERFLOW = 9,
    PM_ERR_UNSUPPORTED_ENV = 10,
    PM_ERR_BUFFER_TOO_SMALL = 11
} pm_status_t;

/**
 * User-facing verification states defined in PRD Section 8.2.
 */
typedef enum pm_verification_state {
    PM_STATE_VERIFIED = 0,
    PM_STATE_WARNING = 1,
    PM_STATE_FAILED = 2,
    PM_STATE_NOT_APPLICABLE = 3
} pm_verification_state_t;

/**
 * Structured error detail populated by engine operations.
 * row, col, and index are 0-based when applicable, or -1 when not applicable.
 */
typedef struct pm_error_detail {
    pm_status_t status;
    int row;
    int col;
    int index;
    char message[256];
} pm_error_detail_t;

/**
 * Startup floating-point capability report via <float.h>.
 * Requires IEEE 754 binary64 compatible characteristics:
 * radix == 2, mant_dig == 53, max_exp >= 1024, min_exp <= -1021, sizeof(double) == 8.
 */
typedef struct pm_numeric_capabilities {
    int supported;
    int radix;
    int mant_dig;
    int max_exp;
    int min_exp;
    size_t sizeof_double;
    char summary[256];
} pm_numeric_capabilities_t;

/**
 * Linear solver tolerances (user-configurable numerical settings).
 * All tolerances must be finite and >= 0.0.
 */
typedef struct pm_linear_tolerances {
    double abs_pivot_tol;
    double rel_pivot_tol;
    double abs_res_tol;
    double rel_res_tol;
} pm_linear_tolerances_t;

/**
 * Verification report for linear-system solving (Ax = b).
 */
typedef struct pm_linear_report {
    pm_verification_state_t state;
    size_t dimension;
    double abs_pivot_tol;
    double rel_pivot_tol;
    double abs_res_tol;
    double rel_res_tol;
    double norm_r_inf;
    double norm_a_inf;
    double norm_x_inf;
    double norm_b_inf;
    double backward_error;
    int backward_error_defined;
    double residual_threshold;
    int residual_passed;
    int near_singular;
    double min_pivot_abs;
    char warning_message[256];
} pm_linear_report_t;

/**
 * Descriptive statistics result and verification summary.
 * When count < 2, sample_defined is 0 and sample_variance / sample_stddev are 0.0
 * (must be presented as "not defined for n < 2").
 */
typedef struct pm_statistics_result {
    pm_verification_state_t state;
    size_t count;
    double min;
    double max;
    double mean;
    double median;
    double pop_variance;
    double pop_stddev;
    double sample_variance;
    double sample_stddev;
    int sample_defined;
    char warning_message[256];
} pm_statistics_result_t;

/* -------------------------------------------------------------------------
 * Version, status, and capability checks
 * ------------------------------------------------------------------------- */

const char *pm_engine_version(void);
const char *pm_engine_build_id(void);
const char *pm_build_target(void);
const char *pm_status_string(pm_status_t status);

/**
 * Checks runtime floating-point binary64 characteristics using <float.h>.
 * Returns PM_OK if supported, PM_ERR_UNSUPPORTED_ENV if unsupported, or
 * PM_ERR_NULL_POINTER if out_cap is NULL.
 */
pm_status_t pm_check_numeric_capabilities(pm_numeric_capabilities_t *out_cap);

/**
 * Returns default linear solver tolerances.
 */
pm_linear_tolerances_t pm_default_linear_tolerances(void);

/* -------------------------------------------------------------------------
 * Vector operations
 * Constraints: 1 <= len <= PROOFMATH_MAX_VECTOR_LEN (10000), finite elements.
 * Aliasing: input and output buffers must NOT overlap unless explicitly noted.
 * Output behavior on failure: output buffer contents are unspecified on error.
 * ------------------------------------------------------------------------- */

/**
 * Computes element-wise vector addition: out[i] = a[i] + b[i].
 * Caller owns all buffers; out_cap must be >= len_a.
 */
pm_status_t pm_vector_add(
    const double *a,
    size_t len_a,
    const double *b,
    size_t len_b,
    double *out,
    size_t out_cap,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
);

/**
 * Computes element-wise vector subtraction: out[i] = a[i] - b[i].
 * Caller owns all buffers; out_cap must be >= len_a.
 */
pm_status_t pm_vector_subtract(
    const double *a,
    size_t len_a,
    const double *b,
    size_t len_b,
    double *out,
    size_t out_cap,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
);

/**
 * Computes dot product sum(a[i] * b[i]) using Neumaier compensated summation.
 * Caller owns all buffers.
 */
pm_status_t pm_vector_dot(
    const double *a,
    size_t len_a,
    const double *b,
    size_t len_b,
    double *out_scalar,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
);

/**
 * Computes Euclidean 2-norm using scaled sum-of-squares to avoid avoidable
 * overflow/underflow.
 */
pm_status_t pm_vector_norm(
    const double *a,
    size_t len_a,
    double *out_scalar,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
);

/* -------------------------------------------------------------------------
 * Matrix operations (row-major dense buffers)
 * Constraints: 1 <= rows, cols <= PROOFMATH_MAX_MATRIX_DIM (128), finite elements.
 * Aliasing: input and output buffers must NOT overlap.
 * Output behavior on failure: output buffer contents are unspecified on error.
 * ------------------------------------------------------------------------- */

/**
 * Computes element-wise matrix addition: out = a + b.
 * out_cap must be >= a_rows * a_cols.
 */
pm_status_t pm_matrix_add(
    const double *a,
    size_t a_rows,
    size_t a_cols,
    const double *b,
    size_t b_rows,
    size_t b_cols,
    double *out,
    size_t out_cap,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
);

/**
 * Computes element-wise matrix subtraction: out = a - b.
 * out_cap must be >= a_rows * a_cols.
 */
pm_status_t pm_matrix_subtract(
    const double *a,
    size_t a_rows,
    size_t a_cols,
    const double *b,
    size_t b_rows,
    size_t b_cols,
    double *out,
    size_t out_cap,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
);

/**
 * Computes matrix product: out(a_rows x b_cols) = a(a_rows x a_cols) * b(b_rows x b_cols).
 * Requires a_cols == b_rows; out_cap must be >= a_rows * b_cols.
 */
pm_status_t pm_matrix_multiply(
    const double *a,
    size_t a_rows,
    size_t a_cols,
    const double *b,
    size_t b_rows,
    size_t b_cols,
    double *out,
    size_t out_cap,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
);

/**
 * Computes matrix transpose: out(cols x rows) = a^T(rows x cols).
 * out_cap must be >= rows * cols.
 */
pm_status_t pm_matrix_transpose(
    const double *a,
    size_t rows,
    size_t cols,
    double *out,
    size_t out_cap,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
);

/* -------------------------------------------------------------------------
 * Linear-system solver (Gaussian elimination with partial pivoting)
 * Constraints: 1 <= n <= PROOFMATH_MAX_MATRIX_DIM (128), A is n x n, b is n.
 * Aliasing: a, b, out_x, and out_residual must NOT overlap.
 * ------------------------------------------------------------------------- */

/**
 * Solves A * x = b using Gaussian elimination with partial pivoting on internal
 * working copies while preserving original A and b for residual verification.
 *
 * Caller provides:
 * - a: n * n row-major matrix
 * - b: length n right-hand side vector
 * - tolerances: optional; if NULL, pm_default_linear_tolerances() is used
 * - out_x: buffer of capacity out_x_cap >= n for solution vector x
 * - out_residual: optional buffer of capacity out_residual_cap >= n for r = b - A*x
 * - out_report: required verification report struct
 * - err: optional error detail struct
 */
pm_status_t pm_solve_linear_system(
    const double *a,
    size_t a_rows,
    size_t a_cols,
    const double *b,
    size_t b_len,
    const pm_linear_tolerances_t *tolerances,
    double *out_x,
    size_t out_x_cap,
    double *out_residual,
    size_t out_residual_cap,
    pm_linear_report_t *out_report,
    pm_error_detail_t *err
);

/**
 * Standalone verification routine for Ax = b using original unmodified A and b.
 * Recomputes r = b - Ax and populates normwise backward-error report.
 */
pm_status_t pm_verify_linear_system(
    const double *a,
    size_t n,
    const double *b,
    const double *x,
    const pm_linear_tolerances_t *tolerances,
    int near_singular,
    double min_pivot_abs,
    double *out_residual,
    size_t out_residual_cap,
    pm_linear_report_t *out_report,
    pm_error_detail_t *err
);

/* -------------------------------------------------------------------------
 * Descriptive statistics
 * Constraints: 1 <= len <= PROOFMATH_MAX_STATS_LEN (100000), finite values.
 * Input array is never mutated (median is computed on an internal copy).
 * ------------------------------------------------------------------------- */

pm_status_t pm_compute_statistics(
    const double *values,
    size_t len,
    pm_statistics_result_t *out_result,
    pm_error_detail_t *err
);

#ifdef __cplusplus
}
#endif

#endif /* PROOFMATH_H */
