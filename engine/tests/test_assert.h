#ifndef PROOFMATH_TEST_ASSERT_H
#define PROOFMATH_TEST_ASSERT_H

#include <math.h>
#include <stdio.h>

#define PM_ASSERT(cond)                                                        \
    do {                                                                       \
        if (!(cond)) {                                                         \
            fprintf(stderr, "ASSERT FAILED (%s:%d): %s\n", __FILE__, __LINE__, #cond); \
            return 1;                                                          \
        }                                                                      \
    } while (0)

#define PM_ASSERT_CLOSE(actual, expected, abs_tol, rel_tol)                    \
    do {                                                                       \
        double _a = (actual);                                                  \
        double _e = (expected);                                                \
        double _diff = fabs(_a - _e);                                          \
        double _bound = (abs_tol) + (rel_tol) * fabs(_e);                      \
        if (!isfinite(_a) || _diff > _bound) {                                 \
            fprintf(                                                           \
                stderr,                                                        \
                "ASSERT CLOSE FAILED (%s:%d): actual=%.17g expected=%.17g diff=%.3e bound=%.3e\n", \
                __FILE__, __LINE__, _a, _e, _diff, _bound                      \
            );                                                                 \
            return 1;                                                          \
        }                                                                      \
    } while (0)

#endif /* PROOFMATH_TEST_ASSERT_H */
