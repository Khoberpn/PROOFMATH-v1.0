#include "proofmath/proofmath.h"
#include "test_assert.h"
#include <math.h>
#include <stdlib.h>

int main(void) {
    pm_numeric_capabilities_t cap;
    pm_error_detail_t err;
    pm_verification_state_t state;
    double a[3] = {1.0, 2.0, 3.0};
    double b[3] = {4.0, 5.0, 6.0};
    double out[3] = {0.0, 0.0, 0.0};
    double scalar = 0.0;
    double nan_val = strtod("NAN", NULL);
    double inf_val = HUGE_VAL;
    double bad_vec[2] = {1.0, 0.0};
    pm_linear_tolerances_t bad_tol;
    pm_linear_report_t report;

    PM_ASSERT(pm_check_numeric_capabilities(&cap) == PM_OK);
    PM_ASSERT(cap.supported == 1);
    PM_ASSERT(cap.radix == 2);
    PM_ASSERT(cap.mant_dig == 53);
    PM_ASSERT(pm_check_numeric_capabilities(NULL) == PM_ERR_NULL_POINTER);

    /* Null pointers */
    PM_ASSERT(pm_vector_add(NULL, 3u, b, 3u, out, 3u, &state, &err) == PM_ERR_NULL_POINTER);
    PM_ASSERT(pm_vector_add(a, 3u, b, 3u, NULL, 3u, &state, &err) == PM_ERR_NULL_POINTER);

    /* Empty & oversized vectors */
    PM_ASSERT(pm_vector_add(a, 0u, b, 0u, out, 3u, &state, &err) == PM_ERR_INVALID_DIMENSION);
    PM_ASSERT(pm_vector_norm(a, PROOFMATH_MAX_VECTOR_LEN + 1u, &scalar, &state, &err) == PM_ERR_INVALID_DIMENSION);

    /* Buffer too small */
    PM_ASSERT(pm_vector_add(a, 3u, b, 3u, out, 2u, &state, &err) == PM_ERR_BUFFER_TOO_SMALL);

    /* Non-finite inputs */
    bad_vec[1] = nan_val;
    PM_ASSERT(pm_vector_norm(bad_vec, 2u, &scalar, &state, &err) == PM_ERR_NON_FINITE_INPUT);
    PM_ASSERT(err.index == 1);

    bad_vec[1] = inf_val;
    PM_ASSERT(pm_vector_norm(bad_vec, 2u, &scalar, &state, &err) == PM_ERR_NON_FINITE_INPUT);
    PM_ASSERT(err.index == 1);

    /* Invalid tolerances */
    bad_tol = pm_default_linear_tolerances();
    bad_tol.abs_pivot_tol = -1e-12;
    PM_ASSERT(pm_solve_linear_system(a, 1u, 1u, b, 1u, &bad_tol, out, 1u, NULL, 0u, &report, &err) == PM_ERR_INVALID_TOLERANCE);

    bad_tol = pm_default_linear_tolerances();
    bad_tol.rel_res_tol = nan_val;
    PM_ASSERT(pm_solve_linear_system(a, 1u, 1u, b, 1u, &bad_tol, out, 1u, NULL, 0u, &report, &err) == PM_ERR_INVALID_TOLERANCE);

    printf("test_validation passed\n");
    return 0;
}
