#include "proofmath/proofmath.h"
#include "test_assert.h"
#include <float.h>

int main(void) {
    pm_error_detail_t err;
    pm_verification_state_t state;
    double a[3] = {1.0, 2.0, 3.0};
    double b[3] = {4.0, 5.0, 6.0};
    double c2[2] = {3.0, 4.0};
    double out[3] = {0.0, 0.0, 0.0};
    double scalar = 0.0;

    /* PRD Fixture: Dot product [1,2,3] . [4,5,6] = 32 */
    PM_ASSERT(pm_vector_dot(a, 3u, b, 3u, &scalar, &state, &err) == PM_OK);
    PM_ASSERT(state == PM_STATE_VERIFIED);
    PM_ASSERT_CLOSE(scalar, 32.0, 1e-12, 1e-12);

    /* PRD Fixture: Euclidean norm [3,4] = 5 */
    PM_ASSERT(pm_vector_norm(c2, 2u, &scalar, &state, &err) == PM_OK);
    PM_ASSERT(state == PM_STATE_VERIFIED);
    PM_ASSERT_CLOSE(scalar, 5.0, 1e-12, 1e-12);

    /* Scaled norm avoids overflow on 1e200 */
    double big[2] = {3e200, 4e200};
    PM_ASSERT(pm_vector_norm(big, 2u, &scalar, &state, &err) == PM_OK);
    PM_ASSERT_CLOSE(scalar, 5e200, 0.0, 1e-12);

    /* Vector addition & subtraction */
    PM_ASSERT(pm_vector_add(a, 3u, b, 3u, out, 3u, &state, &err) == PM_OK);
    PM_ASSERT(state == PM_STATE_VERIFIED);
    PM_ASSERT_CLOSE(out[0], 5.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[1], 7.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[2], 9.0, 1e-12, 1e-12);

    PM_ASSERT(pm_vector_subtract(b, 3u, a, 3u, out, 3u, &state, &err) == PM_OK);
    PM_ASSERT_CLOSE(out[0], 3.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[1], 3.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(out[2], 3.0, 1e-12, 1e-12);

    /* PRD Fixture: Vector mismatch length 2 vs 3 -> Dimension error */
    PM_ASSERT(pm_vector_add(c2, 2u, a, 3u, out, 3u, &state, &err) == PM_ERR_DIMENSION_MISMATCH);
    PM_ASSERT(state == PM_STATE_FAILED);

    /* Compensated summation test: cancellation [1e16, 1, -1e16] . [1, 1, 1] = 1 */
    double comp_a[3] = {1e16, 1.0, -1e16};
    double comp_b[3] = {1.0, 1.0, 1.0};
    PM_ASSERT(pm_vector_dot(comp_a, 3u, comp_b, 3u, &scalar, &state, &err) == PM_OK);
    PM_ASSERT_CLOSE(scalar, 1.0, 1e-12, 1e-12);

    /* Output overflow check */
    double ovf[2] = {DBL_MAX, DBL_MAX};
    PM_ASSERT(pm_vector_add(ovf, 2u, ovf, 2u, out, 2u, &state, &err) == PM_ERR_NON_FINITE_OUTPUT);
    PM_ASSERT(state == PM_STATE_FAILED);

    printf("test_vector passed\n");
    return 0;
}
