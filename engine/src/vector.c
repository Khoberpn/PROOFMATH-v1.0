#include "core/internal.h"
#include <math.h>

static pm_status_t validate_vector_pair(
    const double *a,
    size_t len_a,
    const double *b,
    size_t len_b,
    pm_error_detail_t *err
) {
    pm_status_t st = pm_require_supported_env(err);
    if (st != PM_OK) {
        return st;
    }
    if (a == NULL || b == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Vector input pointer is NULL.");
        return PM_ERR_NULL_POINTER;
    }
    if (len_a == 0u || len_a > PROOFMATH_MAX_VECTOR_LEN) {
        pm_set_error(
            err,
            PM_ERR_INVALID_DIMENSION,
            -1,
            -1,
            -1,
            "Vector A length (%zu) must be between 1 and %u.",
            len_a,
            PROOFMATH_MAX_VECTOR_LEN
        );
        return PM_ERR_INVALID_DIMENSION;
    }
    if (len_b == 0u || len_b > PROOFMATH_MAX_VECTOR_LEN) {
        pm_set_error(
            err,
            PM_ERR_INVALID_DIMENSION,
            -1,
            -1,
            -1,
            "Vector B length (%zu) must be between 1 and %u.",
            len_b,
            PROOFMATH_MAX_VECTOR_LEN
        );
        return PM_ERR_INVALID_DIMENSION;
    }
    if (len_a != len_b) {
        pm_set_error(
            err,
            PM_ERR_DIMENSION_MISMATCH,
            -1,
            -1,
            -1,
            "Vector lengths do not match: A has length %zu, B has length %zu.",
            len_a,
            len_b
        );
        return PM_ERR_DIMENSION_MISMATCH;
    }
    st = pm_validate_finite_array(a, len_a, 0, 0u, err);
    if (st != PM_OK) {
        return st;
    }
    st = pm_validate_finite_array(b, len_b, 0, 0u, err);
    if (st != PM_OK) {
        return st;
    }
    return PM_OK;
}

static pm_status_t vector_binary_op(
    const double *a,
    size_t len_a,
    const double *b,
    size_t len_b,
    double *out,
    size_t out_cap,
    int sign,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
) {
    pm_status_t st;
    size_t i;

    pm_clear_error(err);
    if (out_state != NULL) {
        *out_state = PM_STATE_FAILED;
    }
    st = validate_vector_pair(a, len_a, b, len_b, err);
    if (st != PM_OK) {
        return st;
    }
    if (out == NULL || out_state == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Output pointer is NULL.");
        return PM_ERR_NULL_POINTER;
    }
    if (out_cap < len_a) {
        pm_set_error(
            err,
            PM_ERR_BUFFER_TOO_SMALL,
            -1,
            -1,
            -1,
            "Output vector buffer capacity (%zu) is smaller than required length (%zu).",
            out_cap,
            len_a
        );
        return PM_ERR_BUFFER_TOO_SMALL;
    }

    for (i = 0u; i < len_a; ++i) {
        double val = (sign > 0) ? (a[i] + b[i]) : (a[i] - b[i]);
        if (!isfinite(val)) {
            pm_set_error(
                err,
                PM_ERR_NON_FINITE_OUTPUT,
                -1,
                -1,
                (int)i,
                "Numeric overflow produced a non-finite output at index %zu.",
                i + 1u
            );
            return PM_ERR_NON_FINITE_OUTPUT;
        }
        out[i] = val;
    }

    *out_state = PM_STATE_VERIFIED;
    return PM_OK;
}

pm_status_t pm_vector_add(
    const double *a,
    size_t len_a,
    const double *b,
    size_t len_b,
    double *out,
    size_t out_cap,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
) {
    return vector_binary_op(a, len_a, b, len_b, out, out_cap, +1, out_state, err);
}

pm_status_t pm_vector_subtract(
    const double *a,
    size_t len_a,
    const double *b,
    size_t len_b,
    double *out,
    size_t out_cap,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
) {
    return vector_binary_op(a, len_a, b, len_b, out, out_cap, -1, out_state, err);
}

pm_status_t pm_vector_dot(
    const double *a,
    size_t len_a,
    const double *b,
    size_t len_b,
    double *out_scalar,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
) {
    pm_status_t st;
    double sum = 0.0;
    double c = 0.0;
    double result;
    size_t i;

    pm_clear_error(err);
    if (out_state != NULL) {
        *out_state = PM_STATE_FAILED;
    }
    st = validate_vector_pair(a, len_a, b, len_b, err);
    if (st != PM_OK) {
        return st;
    }
    if (out_scalar == NULL || out_state == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Output pointer is NULL.");
        return PM_ERR_NULL_POINTER;
    }

    /* Neumaier compensated summation */
    for (i = 0u; i < len_a; ++i) {
        double prod = a[i] * b[i];
        double t;
        if (!isfinite(prod)) {
            pm_set_error(
                err,
                PM_ERR_NON_FINITE_OUTPUT,
                -1,
                -1,
                (int)i,
                "Dot product term overflowed at index %zu.",
                i + 1u
            );
            return PM_ERR_NON_FINITE_OUTPUT;
        }
        t = sum + prod;
        if (!isfinite(t)) {
            pm_set_error(
                err,
                PM_ERR_NON_FINITE_OUTPUT,
                -1,
                -1,
                (int)i,
                "Dot product partial sum overflowed at index %zu.",
                i + 1u
            );
            return PM_ERR_NON_FINITE_OUTPUT;
        }
        if (fabs(sum) >= fabs(prod)) {
            c += (sum - t) + prod;
        } else {
            c += (prod - t) + sum;
        }
        sum = t;
    }

    result = sum + c;
    if (!isfinite(result)) {
        pm_set_error(
            err,
            PM_ERR_NON_FINITE_OUTPUT,
            -1,
            -1,
            -1,
            "Dot product final sum overflowed to a non-finite value."
        );
        return PM_ERR_NON_FINITE_OUTPUT;
    }

    *out_scalar = result;
    *out_state = PM_STATE_VERIFIED;
    return PM_OK;
}

pm_status_t pm_vector_norm(
    const double *a,
    size_t len_a,
    double *out_scalar,
    pm_verification_state_t *out_state,
    pm_error_detail_t *err
) {
    pm_status_t st;
    double scale = 0.0;
    double ssq = 1.0;
    double norm;
    size_t i;

    pm_clear_error(err);
    if (out_state != NULL) {
        *out_state = PM_STATE_FAILED;
    }
    st = pm_require_supported_env(err);
    if (st != PM_OK) {
        return st;
    }
    if (a == NULL || out_scalar == NULL || out_state == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Pointer argument is NULL.");
        return PM_ERR_NULL_POINTER;
    }
    if (len_a == 0u || len_a > PROOFMATH_MAX_VECTOR_LEN) {
        pm_set_error(
            err,
            PM_ERR_INVALID_DIMENSION,
            -1,
            -1,
            -1,
            "Vector length (%zu) must be between 1 and %u.",
            len_a,
            PROOFMATH_MAX_VECTOR_LEN
        );
        return PM_ERR_INVALID_DIMENSION;
    }
    st = pm_validate_finite_array(a, len_a, 0, 0u, err);
    if (st != PM_OK) {
        return st;
    }

    /* Scaled sum-of-squares to avoid avoidable overflow/underflow */
    for (i = 0u; i < len_a; ++i) {
        double abs_val = fabs(a[i]);
        if (abs_val > 0.0) {
            if (scale < abs_val) {
                double ratio = scale / abs_val;
                ssq = 1.0 + ssq * (ratio * ratio);
                scale = abs_val;
            } else {
                double ratio = abs_val / scale;
                ssq += ratio * ratio;
            }
        }
    }

    norm = scale * sqrt(ssq);
    if (!isfinite(norm)) {
        pm_set_error(
            err,
            PM_ERR_NON_FINITE_OUTPUT,
            -1,
            -1,
            -1,
            "Euclidean norm overflowed to a non-finite value."
        );
        return PM_ERR_NON_FINITE_OUTPUT;
    }

    *out_scalar = norm;
    *out_state = PM_STATE_VERIFIED;
    return PM_OK;
}
