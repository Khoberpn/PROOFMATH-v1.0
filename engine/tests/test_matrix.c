#include "proofmath/proofmath.h"
#include "test_assert.h"
#include <float.h>

int main(void) {
    pm_error_detail_t err;
    pm_verification_state_t state;
    double a[4] = {1.0, 2.0, 3.0, 4.0};
    double b[4] = {5.0, 6.0, 7.0, 8.0};
    double out[6] = {0.0};

    /* PRD Fixture: [[1,2],[3,4]] x [[5,6],[7,8]] = [[19,22],[43,50]] */
    PM_ASSERT(pm_matrix_multiply(a, 2u, 2u, b, 2u, 2u, out, 4u, &state, &err) == PM_OK);
    PM_ASSERT(state == PM_STATE_VERIFIED);
    PM_ASSERT_CLOSE(out[0], 19.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[1], 22.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[2], 43.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[3], 50.0, 1e-12, 1e-12);

    /* PRD Fixture: Transpose [[1,2,3],[4,5,6]] -> [[1,4],[2,5],[3,6]] */
    double rect[6] = {1.0, 2.0, 3.0, 4.0, 5.0, 6.0};
    PM_ASSERT(pm_matrix_transpose(rect, 2u, 3u, out, 6u, &state, &err) == PM_OK);
    PM_ASSERT(state == PM_STATE_VERIFIED);
    PM_ASSERT_CLOSE(out[0], 1.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[1], 4.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[2], 2.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[3], 5.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[4], 3.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[5], 6.0, 1e-12, 1e-12);

    /* Addition and subtraction */
    PM_ASSERT(pm_matrix_add(a, 2u, 2u, b, 2u, 2u, out, 4u, &state, &err) == PM_OK);
    PM_ASSERT_CLOSE(out[0], 6.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[3], 12.0, 1e-12, 1e-12);

    PM_ASSERT(pm_matrix_subtract(b, 2u, 2u, a, 2u, 2u, out, 4u, &state, &err) == PM_OK);
    PM_ASSERT_CLOSE(out[0], 4.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[3], 4.0, 1e-12, 1e-12);

    /* Incompatible multiply dimensions */
    PM_ASSERT(pm_matrix_multiply(rect, 2u, 3u, b, 2u, 2u, out, 6u, &state, &err) == PM_ERR_DIMENSION_MISMATCH);
    PM_ASSERT(state == PM_STATE_FAILED);

    /* Overflow check */
    double ovf[4] = {DBL_MAX, 1.0, 1.0, 1.0};
    PM_ASSERT(pm_matrix_add(ovf, 2u, 2u, ovf, 2u, 2u, out, 4u, &state, &err) == PM_ERR_NON_FINITE_OUTPUT);

    printf("test_matrix passed\n");
    return 0;
}
