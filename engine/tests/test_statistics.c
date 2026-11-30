#include "proofmath/proofmath.h"
#include "test_assert.h"

int main(void) {
    pm_error_detail_t err;
    pm_statistics_result_t res;

    /* PRD Fixture: [2,4,4,4,5,5,7,9] */
    double data[8] = {9.0, 2.0, 7.0, 4.0, 5.0, 4.0, 5.0, 4.0};
    double orig[8] = {9.0, 2.0, 7.0, 4.0, 5.0, 4.0, 5.0, 4.0};
    PM_ASSERT(pm_compute_statistics(data, 8u, &res, &err) == PM_OK);
    PM_ASSERT(res.state == PM_STATE_VERIFIED);
    PM_ASSERT(res.count == 8u);
    PM_ASSERT(res.sample_defined == 1);
    PM_ASSERT_CLOSE(res.min, 2.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(res.max, 9.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(res.mean, 5.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(res.median, 4.5, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(res.pop_variance, 4.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(res.pop_stddev, 2.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(res.sample_variance, 32.0 / 7.0, 1e-10, 1e-10);
    PM_ASSERT_CLOSE(res.sample_stddev, sqrt(32.0 / 7.0), 1e-10, 1e-10);

    /* Ensure original array was NOT mutated */
    for (size_t i = 0u; i < 8u; ++i) {
        PM_ASSERT(data[i] == orig[i]);
    }

    /* PRD Fixture: Singleton [7] -> sample variance undefined */
    double single[1] = {7.0};
    PM_ASSERT(pm_compute_statistics(single, 1u, &res, &err) == PM_OK);
    PM_ASSERT(res.state == PM_STATE_WARNING);
    PM_ASSERT(res.count == 1u);
    PM_ASSERT(res.sample_defined == 0);
    PM_ASSERT_CLOSE(res.mean, 7.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(res.median, 7.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(res.pop_variance, 0.0, 1e-12, 0.0);

    /* Odd count median */
    double odd[5] = {10.0, 1.0, 5.0, 3.0, 8.0};
    PM_ASSERT(pm_compute_statistics(odd, 5u, &res, &err) == PM_OK);
    PM_ASSERT_CLOSE(res.median, 5.0, 1e-12, 1e-12);

    printf("test_statistics passed\n");
    return 0;
}
