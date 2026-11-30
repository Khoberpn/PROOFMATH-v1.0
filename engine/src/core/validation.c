#include "core/internal.h"
#include <math.h>
#include <stdint.h>

pm_status_t pm_checked_mul_size(size_t a, size_t b, size_t *out_prod) {
    if (out_prod == NULL) {
        return PM_ERR_NULL_POINTER;
    }
    if (a != 0u && b > SIZE_MAX / a) {
        return PM_ERR_SIZE_OVERFLOW;
    }
    *out_prod = a * b;
    return PM_OK;
}

pm_status_t pm_validate_finite_array(
    const double *arr,
    size_t len,
    int is_matrix,
    size_t cols,
    pm_error_detail_t *err
) {
    size_t i;
    if (arr == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Input array pointer is NULL.");
        return PM_ERR_NULL_POINTER;
    }
    for (i = 0u; i < len; ++i) {
        if (!isfinite(arr[i])) {
            if (is_matrix && cols > 0u) {
                int r = (int)(i / cols);
                int c = (int)(i % cols);
                pm_set_error(
                    err,
                    PM_ERR_NON_FINITE_INPUT,
                    r,
                    c,
                    (int)i,
                    "Non-finite value (NaN or Infinity) at row %d, column %d.",
                    r + 1,
                    c + 1
                );
            } else {
                pm_set_error(
                    err,
                    PM_ERR_NON_FINITE_INPUT,
                    -1,
                    -1,
                    (int)i,
                    "Non-finite value (NaN or Infinity) at index %zu.",
                    i + 1u
                );
            }
            return PM_ERR_NON_FINITE_INPUT;
        }
    }
    return PM_OK;
}

pm_linear_tolerances_t pm_default_linear_tolerances(void) {
    pm_linear_tolerances_t tol;
    tol.abs_pivot_tol = PROOFMATH_DEFAULT_ABS_PIVOT_TOL;
    tol.rel_pivot_tol = PROOFMATH_DEFAULT_REL_PIVOT_TOL;
    tol.abs_res_tol = PROOFMATH_DEFAULT_ABS_RES_TOL;
    tol.rel_res_tol = PROOFMATH_DEFAULT_REL_RES_TOL;
    return tol;
}

pm_status_t pm_validate_tolerances(
    const pm_linear_tolerances_t *tol,
    pm_error_detail_t *err
) {
    if (tol == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Tolerances pointer is NULL.");
        return PM_ERR_NULL_POINTER;
    }
    if (!isfinite(tol->abs_pivot_tol) || tol->abs_pivot_tol < 0.0 ||
        !isfinite(tol->rel_pivot_tol) || tol->rel_pivot_tol < 0.0 ||
        !isfinite(tol->abs_res_tol) || tol->abs_res_tol < 0.0 ||
        !isfinite(tol->rel_res_tol) || tol->rel_res_tol < 0.0) {
        pm_set_error(
            err,
            PM_ERR_INVALID_TOLERANCE,
            -1,
            -1,
            -1,
            "All solver tolerances must be finite and >= 0."
        );
        return PM_ERR_INVALID_TOLERANCE;
    }
    return PM_OK;
}

pm_status_t pm_require_supported_env(pm_error_detail_t *err) {
    pm_numeric_capabilities_t cap;
    pm_status_t st = pm_check_numeric_capabilities(&cap);
    if (st != PM_OK) {
        pm_set_error(err, st, -1, -1, -1, "%s", cap.summary);
        return st;
    }
    return PM_OK;
}
