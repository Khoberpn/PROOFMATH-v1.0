#include "core/internal.h"
#include <math.h>

static pm_status_t validate_matrix_dims(
    size_t rows,
    size_t cols,
    const char *label,
    size_t *out_total,
    pm_error_detail_t *err
) {
    pm_status_t st;
    if (rows == 0u || rows > PROOFMATH_MAX_MATRIX_DIM ||
        cols == 0u || cols > PROOFMATH_MAX_MATRIX_DIM) {
        pm_set_error(
            err,
            PM_ERR_INVALID_DIMENSION,
            -1,
            -1,
            -1,
            "Matrix %s dimensions (%zu x %zu) must be between 1 and %u.",
            label,
            rows,
            cols,
            PROOFMATH_MAX_MATRIX_DIM
        );
        return PM_ERR_INVALID_DIMENSION;
    }
    st = pm_checked_mul_size(rows, cols, out_total);
    if (st != PM_OK) {
        pm_set_error(err, st, -1, -1, -1, "Matrix %s dimension product overflowed.", label);
        return st;
    }
    return PM_OK;
}

static pm_status_t matrix_elementwise_op(
    const double *a,
    size_t a_rows,
    size_t a_cols,
    const double *b,
    size_t b_rows,
    size_t b_cols,
    double *out,
    size_t out_cap,
    int sign,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
) {
    pm_status_t st;
    size_t total_a = 0u;
    size_t total_b = 0u;
    size_t i;

    pm_clear_error(err);
    if (out_state != NULL) {
        *out_state = PM_STATE_FAILED;
    }
    st = pm_require_supported_env(err);
    if (st != PM_OK) {
        return st;
    }
    if (a == NULL || b == NULL || out == NULL || out_state == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Matrix pointer argument is NULL.");
        return PM_ERR_NULL_POINTER;
    }
    st = validate_matrix_dims(a_rows, a_cols, "A", &total_a, err);
    if (st != PM_OK) {
        return st;
    }
    st = validate_matrix_dims(b_rows, b_cols, "B", &total_b, err);
    if (st != PM_OK) {
        return st;
    }
    if (a_rows != b_rows || a_cols != b_cols) {
        pm_set_error(
            err,
            PM_ERR_DIMENSION_MISMATCH,
            -1,
            -1,
            -1,
            "Matrix dimensions do not match: A is %zu x %zu, B is %zu x %zu.",
            a_rows,
            a_cols,
            b_rows,
            b_cols
        );
        return PM_ERR_DIMENSION_MISMATCH;
    }
    if (out_cap < total_a) {
        pm_set_error(
            err,
            PM_ERR_BUFFER_TOO_SMALL,
            -1,
            -1,
            -1,
            "Output matrix buffer capacity (%zu) is smaller than required size (%zu).",
            out_cap,
            total_a
        );
        return PM_ERR_BUFFER_TOO_SMALL;
    }
    st = pm_validate_finite_array(a, total_a, 1, a_cols, err);
    if (st != PM_OK) {
        return st;
    }
    st = pm_validate_finite_array(b, total_b, 1, b_cols, err);
    if (st != PM_OK) {
        return st;
    }

    for (i = 0u; i < total_a; ++i) {
        double val = (sign > 0) ? (a[i] + b[i]) : (a[i] - b[i]);
        if (!isfinite(val)) {
            int r = (int)(i / a_cols);
            int c = (int)(i % a_cols);
            pm_set_error(
                err,
                PM_ERR_NON_FINITE_OUTPUT,
                r,
                c,
                (int)i,
                "Numeric overflow produced non-finite value at row %d, column %d.",
                r + 1,
                c + 1
            );
            return PM_ERR_NON_FINITE_OUTPUT;
        }
        out[i] = val;
    }

    *out_state = PM_STATE_VERIFIED;
    return PM_OK;
}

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
) {
    return matrix_elementwise_op(a, a_rows, a_cols, b, b_rows, b_cols, out, out_cap, +1, out_state, err);
}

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
) {
    return matrix_elementwise_op(a, a_rows, a_cols, b, b_rows, b_cols, out, out_cap, -1, out_state, err);
}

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
) {
    pm_status_t st;
    size_t total_a = 0u;
    size_t total_b = 0u;
    size_t total_out = 0u;
    size_t r;
    size_t c;
    size_t k;

    pm_clear_error(err);
    if (out_state != NULL) {
        *out_state = PM_STATE_FAILED;
    }
    st = pm_require_supported_env(err);
    if (st != PM_OK) {
        return st;
    }
    if (a == NULL || b == NULL || out == NULL || out_state == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Matrix pointer argument is NULL.");
        return PM_ERR_NULL_POINTER;
    }
    st = validate_matrix_dims(a_rows, a_cols, "A", &total_a, err);
    if (st != PM_OK) {
        return st;
    }
    st = validate_matrix_dims(b_rows, b_cols, "B", &total_b, err);
    if (st != PM_OK) {
        return st;
    }
    if (a_cols != b_rows) {
        pm_set_error(
            err,
            PM_ERR_DIMENSION_MISMATCH,
            -1,
            -1,
            -1,
            "Incompatible dimensions for matrix multiplication: A has %zu columns, B has %zu rows.",
            a_cols,
            b_rows
        );
        return PM_ERR_DIMENSION_MISMATCH;
    }
    st = pm_checked_mul_size(a_rows, b_cols, &total_out);
    if (st != PM_OK) {
        pm_set_error(err, st, -1, -1, -1, "Output matrix dimension product overflowed.");
        return st;
    }
    if (out_cap < total_out) {
        pm_set_error(
            err,
            PM_ERR_BUFFER_TOO_SMALL,
            -1,
            -1,
            -1,
            "Output matrix buffer capacity (%zu) is smaller than required size (%zu).",
            out_cap,
            total_out
        );
        return PM_ERR_BUFFER_TOO_SMALL;
    }
    st = pm_validate_finite_array(a, total_a, 1, a_cols, err);
    if (st != PM_OK) {
        return st;
    }
    st = pm_validate_finite_array(b, total_b, 1, b_cols, err);
    if (st != PM_OK) {
        return st;
    }

    for (r = 0u; r < a_rows; ++r) {
        for (c = 0u; c < b_cols; ++c) {
            double sum = 0.0;
            double comp = 0.0;
            double final_val;
            for (k = 0u; k < a_cols; ++k) {
                double prod = a[r * a_cols + k] * b[k * b_cols + c];
                double t;
                if (!isfinite(prod)) {
                    pm_set_error(
                        err,
                        PM_ERR_NON_FINITE_OUTPUT,
                        (int)r,
                        (int)c,
                        -1,
                        "Matrix product overflowed at output row %zu, column %zu.",
                        r + 1u,
                        c + 1u
                    );
                    return PM_ERR_NON_FINITE_OUTPUT;
                }
                t = sum + prod;
                if (!isfinite(t)) {
                    pm_set_error(
                        err,
                        PM_ERR_NON_FINITE_OUTPUT,
                        (int)r,
                        (int)c,
                        -1,
                        "Matrix product sum overflowed at output row %zu, column %zu.",
                        r + 1u,
                        c + 1u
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
            final_val = sum + comp;
            if (!isfinite(final_val)) {
                pm_set_error(
                    err,
                    PM_ERR_NON_FINITE_OUTPUT,
                    (int)r,
                    (int)c,
                    -1,
                    "Matrix product final value overflowed at row %zu, column %zu.",
                    r + 1u,
                    c + 1u
                );
                return PM_ERR_NON_FINITE_OUTPUT;
            }
            out[r * b_cols + c] = final_val;
        }
    }

    *out_state = PM_STATE_VERIFIED;
    return PM_OK;
}

pm_status_t pm_matrix_transpose(
    const double *a,
    size_t rows,
    size_t cols,
    double *out,
    size_t out_cap,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
) {
    pm_status_t st;
    size_t total = 0u;
    size_t r;
    size_t c;

    pm_clear_error(err);
    if (out_state != NULL) {
        *out_state = PM_STATE_FAILED;
    }
    st = pm_require_supported_env(err);
    if (st != PM_OK) {
        return st;
    }
    if (a == NULL || out == NULL || out_state == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Matrix pointer argument is NULL.");
        return PM_ERR_NULL_POINTER;
    }
    st = validate_matrix_dims(rows, cols, "A", &total, err);
    if (st != PM_OK) {
        return st;
    }
    if (out_cap < total) {
        pm_set_error(
            err,
            PM_ERR_BUFFER_TOO_SMALL,
            -1,
            -1,
            -1,
            "Output matrix buffer capacity (%zu) is smaller than required size (%zu).",
            out_cap,
            total
        );
        return PM_ERR_BUFFER_TOO_SMALL;
    }
    st = pm_validate_finite_array(a, total, 1, cols, err);
    if (st != PM_OK) {
        return st;
    }

    for (r = 0u; r < rows; ++r) {
        for (c = 0u; c < cols; ++c) {
            out[c * rows + r] = a[r * cols + c];
        }
    }

    *out_state = PM_STATE_VERIFIED;
    return PM_OK;
}
