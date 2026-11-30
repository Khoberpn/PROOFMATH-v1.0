#include "core/internal.h"
#include <float.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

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
) {
    pm_status_t st;
    pm_linear_tolerances_t tol;
    size_t n;
    size_t total_a = 0u;
    size_t alloc_a_bytes = 0u;
    size_t alloc_b_bytes = 0u;
    double *a_work = NULL;
    double *b_work = NULL;
    double a_scale = 0.0;
    double pivot_threshold = 0.0;
    double min_pivot_abs = DBL_MAX;
    int near_singular = 0;
    size_t k;
    size_t r;
    size_t c;

    pm_clear_error(err);
    if (out_report != NULL) {
        memset(out_report, 0, sizeof(*out_report));
        out_report->state = PM_STATE_FAILED;
    }

    st = pm_require_supported_env(err);
    if (st != PM_OK) {
        return st;
    }

    if (a == NULL || b == NULL || out_x == NULL || out_report == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Null pointer passed to linear solver.");
        return PM_ERR_NULL_POINTER;
    }

    if (a_rows == 0u || a_rows > PROOFMATH_MAX_MATRIX_DIM ||
        a_cols == 0u || a_cols > PROOFMATH_MAX_MATRIX_DIM) {
        pm_set_error(
            err,
            PM_ERR_INVALID_DIMENSION,
            -1,
            -1,
            -1,
            "Matrix A dimensions (%zu x %zu) must be between 1 and %u.",
            a_rows,
            a_cols,
            PROOFMATH_MAX_MATRIX_DIM
        );
        return PM_ERR_INVALID_DIMENSION;
    }

    if (a_rows != a_cols) {
        pm_set_error(
            err,
            PM_ERR_DIMENSION_MISMATCH,
            -1,
            -1,
            -1,
            "Linear solver requires a square matrix A; received %zu x %zu.",
            a_rows,
            a_cols
        );
        return PM_ERR_DIMENSION_MISMATCH;
    }

    n = a_rows;
    if (b_len != n) {
        pm_set_error(
            err,
            PM_ERR_DIMENSION_MISMATCH,
            -1,
            -1,
            -1,
            "Vector b length (%zu) must match matrix A dimension (%zu).",
            b_len,
            n
        );
        return PM_ERR_DIMENSION_MISMATCH;
    }

    if (out_x_cap < n) {
        pm_set_error(
            err,
            PM_ERR_BUFFER_TOO_SMALL,
            -1,
            -1,
            -1,
            "Solution buffer capacity (%zu) is smaller than dimension (%zu).",
            out_x_cap,
            n
        );
        return PM_ERR_BUFFER_TOO_SMALL;
    }

    if (out_residual != NULL && out_residual_cap < n) {
        pm_set_error(
            err,
            PM_ERR_BUFFER_TOO_SMALL,
            -1,
            -1,
            -1,
            "Residual buffer capacity (%zu) is smaller than dimension (%zu).",
            out_residual_cap,
            n
        );
        return PM_ERR_BUFFER_TOO_SMALL;
    }

    tol = (tolerances != NULL) ? *tolerances : pm_default_linear_tolerances();
    st = pm_validate_tolerances(&tol, err);
    if (st != PM_OK) {
        return st;
    }

    out_report->dimension = n;
    out_report->abs_pivot_tol = tol.abs_pivot_tol;
    out_report->rel_pivot_tol = tol.rel_pivot_tol;
    out_report->abs_res_tol = tol.abs_res_tol;
    out_report->rel_res_tol = tol.rel_res_tol;

    st = pm_checked_mul_size(n, n, &total_a);
    if (st != PM_OK) {
        pm_set_error(err, st, -1, -1, -1, "Matrix dimension product overflowed.");
        return st;
    }
    st = pm_validate_finite_array(a, total_a, 1, n, err);
    if (st != PM_OK) {
        return st;
    }
    st = pm_validate_finite_array(b, n, 0, 0u, err);
    if (st != PM_OK) {
        return st;
    }

    st = pm_checked_mul_size(total_a, sizeof(double), &alloc_a_bytes);
    if (st != PM_OK) {
        pm_set_error(err, st, -1, -1, -1, "Matrix byte size overflowed.");
        return st;
    }
    st = pm_checked_mul_size(n, sizeof(double), &alloc_b_bytes);
    if (st != PM_OK) {
        pm_set_error(err, st, -1, -1, -1, "Vector byte size overflowed.");
        return st;
    }

    a_work = (double *)malloc(alloc_a_bytes);
    b_work = (double *)malloc(alloc_b_bytes);
    if (a_work == NULL || b_work == NULL) {
        free(a_work);
        free(b_work);
        pm_set_error(err, PM_ERR_ALLOCATION_FAILED, -1, -1, -1, "Failed to allocate solver working buffers.");
        return PM_ERR_ALLOCATION_FAILED;
    }

    memcpy(a_work, a, alloc_a_bytes);
    memcpy(b_work, b, alloc_b_bytes);

    /* Compute A_scale = ||A||_inf on original matrix */
    for (r = 0u; r < n; ++r) {
        double row_sum = 0.0;
        for (c = 0u; c < n; ++c) {
            row_sum += fabs(a[r * n + c]);
            if (!isfinite(row_sum)) {
                free(a_work);
                free(b_work);
                pm_set_error(
                    err,
                    PM_ERR_NON_FINITE_OUTPUT,
                    (int)r,
                    (int)c,
                    -1,
                    "Matrix infinity norm overflowed at row %zu.",
                    r + 1u
                );
                return PM_ERR_NON_FINITE_OUTPUT;
            }
        }
        if (row_sum > a_scale) {
            a_scale = row_sum;
        }
    }

    pivot_threshold = tol.abs_pivot_tol + tol.rel_pivot_tol * a_scale;
    if (!isfinite(pivot_threshold)) {
        free(a_work);
        free(b_work);
        pm_set_error(err, PM_ERR_NON_FINITE_OUTPUT, -1, -1, -1, "Pivot threshold overflowed.");
        return PM_ERR_NON_FINITE_OUTPUT;
    }

    /* Gaussian elimination with partial pivoting */
    for (k = 0u; k < n; ++k) {
        size_t pivot_row = k;
        double pivot_abs = fabs(a_work[k * n + k]);
        double pivot_val;

        for (r = k + 1u; r < n; ++r) {
            double cand_abs = fabs(a_work[r * n + k]);
            if (cand_abs > pivot_abs) {
                pivot_abs = cand_abs;
                pivot_row = r;
            }
        }

        if (pivot_abs == 0.0) {
            out_report->state = PM_STATE_FAILED;
            out_report->norm_a_inf = a_scale;
            out_report->min_pivot_abs = 0.0;
            snprintf(
                out_report->warning_message,
                sizeof(out_report->warning_message),
                "Matrix is singular (zero pivot at column %zu).",
                k + 1u
            );
            free(a_work);
            free(b_work);
            pm_set_error(
                err,
                PM_ERR_SINGULAR_MATRIX,
                (int)k,
                (int)k,
                -1,
                "Singular matrix: zero pivot encountered at step %zu.",
                k + 1u
            );
            return PM_ERR_SINGULAR_MATRIX;
        }

        if (pivot_abs < min_pivot_abs) {
            min_pivot_abs = pivot_abs;
        }
        if (pivot_abs <= pivot_threshold) {
            near_singular = 1;
        }

        if (pivot_row != k) {
            double tmp_b = b_work[k];
            b_work[k] = b_work[pivot_row];
            b_work[pivot_row] = tmp_b;
            for (c = k; c < n; ++c) {
                double tmp_a = a_work[k * n + c];
                a_work[k * n + c] = a_work[pivot_row * n + c];
                a_work[pivot_row * n + c] = tmp_a;
            }
        }

        pivot_val = a_work[k * n + k];
        for (r = k + 1u; r < n; ++r) {
            double factor = a_work[r * n + k] / pivot_val;
            if (!isfinite(factor)) {
                free(a_work);
                free(b_work);
                pm_set_error(
                    err,
                    PM_ERR_NON_FINITE_OUTPUT,
                    (int)r,
                    (int)k,
                    -1,
                    "Elimination multiplier overflowed at row %zu, column %zu.",
                    r + 1u,
                    k + 1u
                );
                return PM_ERR_NON_FINITE_OUTPUT;
            }
            a_work[r * n + k] = 0.0;
            for (c = k + 1u; c < n; ++c) {
                double updated = a_work[r * n + c] - factor * a_work[k * n + c];
                if (!isfinite(updated)) {
                    free(a_work);
                    free(b_work);
                    pm_set_error(
                        err,
                        PM_ERR_NON_FINITE_OUTPUT,
                        (int)r,
                        (int)c,
                        -1,
                        "Elimination produced non-finite value at row %zu, column %zu.",
                        r + 1u,
                        c + 1u
                    );
                    return PM_ERR_NON_FINITE_OUTPUT;
                }
                a_work[r * n + c] = updated;
            }
            b_work[r] = b_work[r] - factor * b_work[k];
            if (!isfinite(b_work[r])) {
                free(a_work);
                free(b_work);
                pm_set_error(
                    err,
                    PM_ERR_NON_FINITE_OUTPUT,
                    (int)r,
                    -1,
                    (int)r,
                    "Right-hand side elimination produced non-finite value at row %zu.",
                    r + 1u
                );
                return PM_ERR_NON_FINITE_OUTPUT;
            }
        }
    }

    /* Back substitution */
    for (k = n; k > 0u; --k) {
        size_t row = k - 1u;
        double sum = 0.0;
        double comp = 0.0;
        double rhs;
        double x_val;
        for (c = row + 1u; c < n; ++c) {
            double prod = a_work[row * n + c] * out_x[c];
            double t;
            if (!isfinite(prod)) {
                free(a_work);
                free(b_work);
                pm_set_error(
                    err,
                    PM_ERR_NON_FINITE_OUTPUT,
                    (int)row,
                    (int)c,
                    -1,
                    "Back-substitution product overflowed at row %zu.",
                    row + 1u
                );
                return PM_ERR_NON_FINITE_OUTPUT;
            }
            t = sum + prod;
            if (!isfinite(t)) {
                free(a_work);
                free(b_work);
                pm_set_error(
                    err,
                    PM_ERR_NON_FINITE_OUTPUT,
                    (int)row,
                    (int)c,
                    -1,
                    "Back-substitution sum overflowed at row %zu.",
                    row + 1u
                );
                return PM_ERR_NON_FINITE_OUTPUT;
            }
            if (fabs(sum) >= fabs(prod)) {
                comp += (sum - t) + prod;
            } else {
                comp += (prod - t) + sum;
            }
            sum = t;
        }
        rhs = b_work[row] - (sum + comp);
        x_val = rhs / a_work[row * n + row];
        if (!isfinite(x_val)) {
            free(a_work);
            free(b_work);
            pm_set_error(
                err,
                PM_ERR_NON_FINITE_OUTPUT,
                (int)row,
                (int)row,
                (int)row,
                "Back-substitution produced non-finite solution at component %zu.",
                row + 1u
            );
            return PM_ERR_NON_FINITE_OUTPUT;
        }
        out_x[row] = x_val;
    }

    free(a_work);
    free(b_work);

    /* Independent verification pass against unmodified A and b */
    return pm_verify_linear_system(
        a,
        n,
        b,
        out_x,
        &tol,
        near_singular,
        min_pivot_abs,
        out_residual,
        out_residual_cap,
        out_report,
        err
    );
}
