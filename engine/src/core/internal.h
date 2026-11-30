#ifndef PROOFMATH_INTERNAL_H
#define PROOFMATH_INTERNAL_H

#include <stddef.h>
#include "proofmath/proofmath.h"

void pm_set_error(
    pm_error_detail_t *err,
    pm_status_t status,
    int row,
    int col,
    int index,
    const char *fmt,
    ...
);

void pm_clear_error(pm_error_detail_t *err);

pm_status_t pm_checked_mul_size(size_t a, size_t b, size_t *out_prod);

pm_status_t pm_validate_finite_array(
    const double *arr,
    size_t len,
    int is_matrix,
    size_t cols,
    pm_error_detail_t *err
);

pm_status_t pm_validate_tolerances(
    const pm_linear_tolerances_t *tol,
    pm_error_detail_t *err
);

pm_status_t pm_require_supported_env(pm_error_detail_t *err);

#endif /* PROOFMATH_INTERNAL_H */
