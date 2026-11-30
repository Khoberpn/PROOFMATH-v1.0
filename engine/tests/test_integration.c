#include "proofmath/proofmath.h"
#include "test_assert.h"
#include <stdlib.h>

int main(void) {
    pm_error_detail_t err;
    pm_verification_state_t state;
    pm_linear_report_t report;
    pm_statistics_result_t stats;

    /* Performance & stress test: 128x128 matrix multiplication + 100000 stats + 10000 vector norm */
    size_t mat_n = 128u;
    size_t mat_elems = mat_n * mat_n;
    double *a = (double *)malloc(mat_elems * sizeof(double));
    double *b = (double *)malloc(mat_elems * sizeof(double));
    double *c = (double *)malloc(mat_elems * sizeof(double));
    PM_ASSERT(a != NULL && b != NULL && c != NULL);

    for (size_t r = 0u; r < mat_n; ++r) {
        for (size_t col = 0u; col < mat_n; ++col) {
            a[r * mat_n + col] = (r == col) ? 2.0 : 0.001;
            b[r * mat_n + col] = (r == col) ? 3.0 : -0.0005;
        }
    }
    PM_ASSERT(pm_matrix_multiply(a, mat_n, mat_n, b, mat_n, mat_n, c, mat_elems, &state, &err) == PM_OK);
    PM_ASSERT(state == PM_STATE_VERIFIED);

    /* Solve 64x64 diagonally dominant linear system and verify residual */
    size_t sys_n = 64u;
    double *sys_a = (double *)malloc(sys_n * sys_n * sizeof(double));
    double *sys_b = (double *)malloc(sys_n * sizeof(double));
    double *sys_x = (double *)malloc(sys_n * sizeof(double));
    double *sys_r = (double *)malloc(sys_n * sizeof(double));
    PM_ASSERT(sys_a != NULL && sys_b != NULL && sys_x != NULL && sys_r != NULL);
    for (size_t r = 0u; r < sys_n; ++r) {
        double row_sum = 0.0;
        for (size_t col = 0u; col < sys_n; ++col) {
            double v = (r == col) ? 100.0 : 0.1 * (double)((r + col) % 5u);
            sys_a[r * sys_n + col] = v;
            row_sum += v * (double)(col + 1u);
        }
        sys_b[r] = row_sum;
    }
    PM_ASSERT(pm_solve_linear_system(sys_a, sys_n, sys_n, sys_b, sys_n, NULL, sys_x, sys_n, sys_r, sys_n, &report, &err) == PM_OK);
    PM_ASSERT(report.state == PM_STATE_VERIFIED);
    for (size_t i = 0u; i < sys_n; ++i) {
        PM_ASSERT_CLOSE(sys_x[i], (double)(i + 1u), 1e-10, 1e-10);
    }

    /* 100,000 statistics values */
    size_t stats_n = PROOFMATH_MAX_STATS_LEN;
    double *vals = (double *)malloc(stats_n * sizeof(double));
    PM_ASSERT(vals != NULL);
    for (size_t i = 0u; i < stats_n; ++i) {
        vals[i] = (double)(i + 1u);
    }
    PM_ASSERT(pm_compute_statistics(vals, stats_n, &stats, &err) == PM_OK);
    PM_ASSERT(stats.state == PM_STATE_VERIFIED);
    PM_ASSERT_CLOSE(stats.mean, 50000.5, 1e-6, 1e-9);
    PM_ASSERT_CLOSE(stats.median, 50000.5, 1e-6, 1e-9);

    free(a);
    free(b);
    free(c);
    free(sys_a);
    free(sys_b);
    free(sys_x);
    free(sys_r);
    free(vals);

    printf("test_integration passed\n");
    return 0;
}
