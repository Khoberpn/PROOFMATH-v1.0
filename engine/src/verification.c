#include "core/internal.h"
#include <math.h>
#include <stdio.h>
#include <string.h>

static pm_status_t compute_matrix_inf_norm(
    const double *a,
    size_t n,
    double *out_norm,
    pm_error_detail_t *err
) {
    size_t r;
    size_t c;
    double max_sum = 0.0;

    for (r = 0u; r < n; ++r) {
        double row_sum = 0.0;
        double comp = 0.0;
        double total_row;
        for (c = 0u; c < n; ++c) {
            double v = fabs(a[r * n + c]);
            double t = row_sum + v;
            if (!isfinite(t)) {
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
            if (row_sum >= v) {
                comp += (row_sum - t) + v;
            } else {
                comp += (v - t) + row_sum;
            }
            row_sum = t;
        }
        total_row = row_sum + comp;
        if (!isfinite(total_row)) {
            pm_set_error(
                err,
                PM_ERR_NON_FINITE_OUTPUT,
                (int)r,
                -1,
                -1,
                "Matrix infinity norm row sum overflowed at row %zu.",
                r + 1u
            );
            return PM_ERR_NON_FINITE_OUTPUT;
        }
        if (total_row > max_sum) {
            max_sum = total_row;
        }
    }

    *out_norm = max_sum;
    return PM_OK;
}

static double compute_vector_inf_norm(const double *v, size_t n) {
    size_t i;
    double max_val = 0.0;
    for (i = 0u; i < n; ++i) {
        double abs_val = fabs(v[i]);
        if (abs_val > max_val) {
            max_val = abs_val;
        }
    }
    return max_val;
}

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
) {
    pm_status_t st;
    pm_linear_tolerances_t tol;
    double norm_a_inf = 0.0;
    double norm_x_inf = 0.0;
    double norm_b_inf = 0.0;
    double norm_r_inf = 0.0;
    double scale_term = 0.0;
    double threshold = 0.0;
    size_t total_a = 0u;
    size_t r;
    size_t c;

    pm_clear_error(err);
    st = pm_require_supported_env(err);
    if (st != PM_OK) {
        return st;
    }
    if (a == NULL || b == NULL || x == NULL || out_report == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Null pointer passed to linear verifier.");
        return PM_ERR_NULL_POINTER;
    }
    if (n == 0u || n > PROOFMATH_MAX_MATRIX_DIM) {
        pm_set_error(
            err,
            PM_ERR_INVALID_DIMENSION,
            -1,
            -1,
            -1,
            "Linear system dimension (%zu) must be between 1 and %u.",
            n,
            PROOFMATH_MAX_MATRIX_DIM
        );
        return PM_ERR_INVALID_DIMENSION;
    }
    st = pm_checked_mul_size(n, n, &total_a);
    if (st != PM_OK) {
        pm_set_error(err, st, -1, -1, -1, "Matrix size overflow in verifier.");
        return st;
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

    st = pm_validate_finite_array(a, total_a, 1, n, err);
    if (st != PM_OK) {
        return st;
    }
    st = pm_validate_finite_array(b, n, 0, 0u, err);
    if (st != PM_OK) {
        return st;
    }
    st = pm_validate_finite_array(x, n, 0, 0u, err);
    if (st != PM_OK) {
        return st;
    }

    memset(out_report, 0, sizeof(*out_report));
    out_report->state = PM_STATE_FAILED;
    out_report->dimension = n;
    out_report->abs_pivot_tol = tol.abs_pivot_tol;
    out_report->rel_pivot_tol = tol.rel_pivot_tol;
    out_report->abs_res_tol = tol.abs_res_tol;
    out_report->rel_res_tol = tol.rel_res_tol;
    out_report->near_singular = near_singular ? 1 : 0;
    out_report->min_pivot_abs = min_pivot_abs;

    st = compute_matrix_inf_norm(a, n, &norm_a_inf, err);
    if (st != PM_OK) {
        return st;
    }
    norm_x_inf = compute_vector_inf_norm(x, n);
    norm_b_inf = compute_vector_inf_norm(b, n);

    for (r = 0u; r < n; ++r) {
        double ax_sum = 0.0;
        double ax_comp = 0.0;
        double ax_row;
        double res_i;
        double abs_res_i;
        for (c = 0u; c < n; ++c) {
            double prod = a[r * n + c] * x[c];
            double t;
            if (!isfinite(prod)) {
                pm_set_error(
                    err,
                    PM_ERR_NON_FINITE_OUTPUT,
                    (int)r,
                    (int)c,
                    -1,
                    "Residual computation overflowed at row %zu, column %zu.",
                    r + 1u,
                    c + 1u
                );
                return PM_ERR_NON_FINITE_OUTPUT;
            }
            t = ax_sum + prod;
            if (!isfinite(t)) {
                pm_set_error(
                    err,
                    PM_ERR_NON_FINITE_OUTPUT,
                    (int)r,
                    (int)c,
                    -1,
                    "Residual accumulation overflowed at row %zu.",
                    r + 1u
                );
                return PM_ERR_NON_FINITE_OUTPUT;
            }
            if (fabs(ax_sum) >= fabs(prod)) {
                ax_comp += (ax_sum - t) + prod;
            } else {
                ax_comp += (prod - t) + ax_sum;
            }
            ax_sum = t;
        }
        ax_row = ax_sum + ax_comp;
        res_i = b[r] - ax_row;
        if (!isfinite(res_i)) {
            pm_set_error(
                err,
                PM_ERR_NON_FINITE_OUTPUT,
                (int)r,
                -1,
                (int)r,
                "Residual value overflowed at row %zu.",
                r + 1u
            );
            return PM_ERR_NON_FINITE_OUTPUT;
        }
        if (out_residual != NULL) {
            out_residual[r] = res_i;
        }
        abs_res_i = fabs(res_i);
        if (abs_res_i > norm_r_inf) {
            norm_r_inf = abs_res_i;
        }
    }

    scale_term = norm_a_inf * norm_x_inf + norm_b_inf;
    if (!isfinite(scale_term)) {
        pm_set_error(
            err,
            PM_ERR_NON_FINITE_OUTPUT,
            -1,
            -1,
            -1,
            "Backward-error scale term (||A||_inf * ||x||_inf + ||b||_inf) overflowed."
        );
        return PM_ERR_NON_FINITE_OUTPUT;
    }

    threshold = tol.abs_res_tol + tol.rel_res_tol * scale_term;
    if (!isfinite(threshold)) {
        pm_set_error(
            err,
            PM_ERR_NON_FINITE_OUTPUT,
            -1,
            -1,
            -1,
            "Residual verification threshold overflowed."
        );
        return PM_ERR_NON_FINITE_OUTPUT;
    }

    out_report->norm_r_inf = norm_r_inf;
    out_report->norm_a_inf = norm_a_inf;
    out_report->norm_x_inf = norm_x_inf;
    out_report->norm_b_inf = norm_b_inf;
    out_report->residual_threshold = threshold;
    out_report->residual_passed = (norm_r_inf <= threshold) ? 1 : 0;

    if (scale_term > 0.0) {
        out_report->backward_error = norm_r_inf / scale_term;
        out_report->backward_error_defined = isfinite(out_report->backward_error) ? 1 : 0;
    } else {
        /* Explicit zero-scale handling without division by zero */
        out_report->backward_error = 0.0;
        out_report->backward_error_defined = 0;
    }

    if (out_report->near_singular && !out_report->residual_passed) {
        out_report->state = PM_STATE_WARNING;
        snprintf(
            out_report->warning_message,
            sizeof(out_report->warning_message),
            "Matrix may be singular or near-singular (min |pivot|=%.3e) and residual threshold was not met.",
            min_pivot_abs
        );
    } else if (out_report->near_singular) {
        out_report->state = PM_STATE_WARNING;
        snprintf(
            out_report->warning_message,
            sizeof(out_report->warning_message),
            "Matrix may be singular or near-singular (min |pivot|=%.3e); solution cannot be marked VERIFIED.",
            min_pivot_abs
        );
    } else if (!out_report->residual_passed) {
        out_report->state = PM_STATE_WARNING;
        snprintf(
            out_report->warning_message,
            sizeof(out_report->warning_message),
            "Residual threshold not met (||r||_inf=%.3e > threshold=%.3e).",
            norm_r_inf,
            threshold
        );
    } else {
        out_report->state = PM_STATE_VERIFIED;
        out_report->warning_message[0] = '\0';
    }

    return PM_OK;
}
