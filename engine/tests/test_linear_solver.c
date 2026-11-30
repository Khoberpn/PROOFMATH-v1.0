#include "proofmath/proofmath.h"
#include "test_assert.h"

int main(void) {
    pm_error_detail_t err;
    pm_linear_report_t report;
    double x[3] = {0.0};
    double res[3] = {0.0};

    /* PRD Fixture: A=[[2,1],[1,3]], b=[5,6] -> x=[1.8, 1.4] */
    double a1[4] = {2.0, 1.0, 1.0, 3.0};
    double b1[2] = {5.0, 6.0};
    PM_ASSERT(pm_solve_linear_system(a1, 2u, 2u, b1, 2u, NULL, x, 2u, res, 2u, &report, &err) == PM_OK);
    PM_ASSERT(report.state == PM_STATE_VERIFIED);
    PM_ASSERT(report.residual_passed == 1);
    PM_ASSERT(report.near_singular == 0);
    PM_ASSERT_CLOSE(x[0], 1.8, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(x[1], 1.4, 1e-12, 1e-12);
    PM_ASSERT(report.norm_r_inf <= report.residual_threshold);

    /* Partial pivoting required (zero in (0,0)) */
    double a_piv[4] = {0.0, 2.0, 3.0, 4.0};
    double b_piv[2] = {4.0, 14.0};
    PM_ASSERT(pm_solve_linear_system(a_piv, 2u, 2u, b_piv, 2u, NULL, x, 2u, res, 2u, &report, &err) == PM_OK);
    PM_ASSERT(report.state == PM_STATE_VERIFIED);
    PM_ASSERT_CLOSE(x[0], 2.0, 1e-12, 1e-12);
    PM_ASSERT_CLOSE(x[1], 2.0, 1e-12, 1e-12);

    /* PRD Fixture: Singular system A=[[1,2],[2,4]], b=[3,6] */
    double a_sing[4] = {1.0, 2.0, 2.0, 4.0};
    double b_sing[2] = {3.0, 6.0};
    PM_ASSERT(pm_solve_linear_system(a_sing, 2u, 2u, b_sing, 2u, NULL, x, 2u, res, 2u, &report, &err) == PM_ERR_SINGULAR_MATRIX);
    PM_ASSERT(report.state == PM_STATE_FAILED);

    /* Near-singular system triggers WARNING and never VERIFIED */
    double a_near[4] = {1.0, 1.0, 1.0, 1.0 + 1e-14};
    double b_near[2] = {2.0, 2.0 + 1e-14};
    PM_ASSERT(pm_solve_linear_system(a_near, 2u, 2u, b_near, 2u, NULL, x, 2u, res, 2u, &report, &err) == PM_OK);
    PM_ASSERT(report.near_singular == 1);
    PM_ASSERT(report.state == PM_STATE_WARNING);

    /* Zero RHS and zero solution edge case (backward error scale_term == 0) */
    double a_id[4] = {1.0, 0.0, 0.0, 1.0};
    double b_zero[2] = {0.0, 0.0};
    PM_ASSERT(pm_solve_linear_system(a_id, 2u, 2u, b_zero, 2u, NULL, x, 2u, res, 2u, &report, &err) == PM_OK);
    PM_ASSERT(report.state == PM_STATE_VERIFIED);
    PM_ASSERT(report.backward_error_defined == 0);
    PM_ASSERT_CLOSE(x[0], 0.0, 1e-15, 0.0);
    PM_ASSERT_CLOSE(x[1], 0.0, 1e-15, 0.0);

    /* Non-square matrix & b length mismatch */
    double a_rect[6] = {1.0, 2.0, 3.0, 4.0, 5.0, 6.0};
    PM_ASSERT(pm_solve_linear_system(a_rect, 2u, 3u, b1, 2u, NULL, x, 3u, res, 3u, &report, &err) == PM_ERR_DIMENSION_MISMATCH);
    PM_ASSERT(pm_solve_linear_system(a1, 2u, 2u, b1, 1u, NULL, x, 2u, res, 2u, &report, &err) == PM_ERR_DIMENSION_MISMATCH);

    printf("test_linear_solver passed\n");
    return 0;
}
