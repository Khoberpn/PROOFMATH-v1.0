#include "core/internal.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int compare_finite_doubles(const void *pa, const void *pb) {
    double a = *(const double *)pa;
    double b = *(const double *)pb;
    if (a < b) {
        return -1;
    }
    if (a > b) {
        return 1;
    }
    return 0;
}

pm_status_t pm_compute_statistics(
    const double *values,
    size_t len,
    pm_statistics_result_t *out_result,
    pm_error_detail_t *err
) {
    pm_status_t st;
    size_t i;
    size_t alloc_bytes = 0u;
    double *sorted = NULL;
    double mean = 0.0;
    double m2 = 0.0;
    double min_val;
    double max_val;
    double pop_var;
    double pop_sd;
    double median_val;

    pm_clear_error(err);
    if (out_result != NULL) {
        memset(out_result, 0, sizeof(*out_result));
        out_result->state = PM_STATE_FAILED;
    }

    st = pm_require_supported_env(err);
    if (st != PM_OK) {
        return st;
    }
    if (values == NULL || out_result == NULL) {
        pm_set_error(err, PM_ERR_NULL_POINTER, -1, -1, -1, "Null pointer passed to statistics engine.");
        return PM_ERR_NULL_POINTER;
    }
    if (len == 0u || len > PROOFMATH_MAX_STATS_LEN) {
        pm_set_error(
            err,
            PM_ERR_INVALID_DIMENSION,
            -1,
            -1,
            -1,
            "Dataset length (%zu) must be between 1 and %u.",
            len,
            PROOFMATH_MAX_STATS_LEN
        );
        return PM_ERR_INVALID_DIMENSION;
    }

    st = pm_validate_finite_array(values, len, 0, 0u, err);
    if (st != PM_OK) {
        return st;
    }

    /* Welford's online algorithm for mean and variance */
    min_val = values[0];
    max_val = values[0];
    for (i = 0u; i < len; ++i) {
        double x = values[i];
        double delta;
        double delta2;
        double n_d = (double)(i + 1u);

        if (x < min_val) {
            min_val = x;
        }
        if (x > max_val) {
            max_val = x;
        }

        delta = x - mean;
        if (!isfinite(delta)) {
            pm_set_error(
                err,
                PM_ERR_NON_FINITE_OUTPUT,
                -1,
                -1,
                (int)i,
                "Welford delta overflowed at index %zu.",
                i + 1u
            );
            return PM_ERR_NON_FINITE_OUTPUT;
        }
        mean += delta / n_d;
        delta2 = x - mean;
        if (!isfinite(mean) || !isfinite(delta2)) {
            pm_set_error(
                err,
                PM_ERR_NON_FINITE_OUTPUT,
                -1,
                -1,
                (int)i,
                "Mean accumulation overflowed at index %zu.",
                i + 1u
            );
            return PM_ERR_NON_FINITE_OUTPUT;
        }
        m2 += delta * delta2;
        if (!isfinite(m2)) {
            pm_set_error(
                err,
                PM_ERR_NON_FINITE_OUTPUT,
                -1,
                -1,
                (int)i,
                "Variance sum-of-squares overflowed at index %zu.",
                i + 1u
            );
            return PM_ERR_NON_FINITE_OUTPUT;
        }
    }

    pop_var = m2 / (double)len;
    if (pop_var < 0.0 && pop_var > -1e-18) {
        pop_var = 0.0;
    }
    pop_sd = sqrt(pop_var);
    if (!isfinite(pop_var) || !isfinite(pop_sd)) {
        pm_set_error(err, PM_ERR_NON_FINITE_OUTPUT, -1, -1, -1, "Population variance/stddev overflowed.");
        return PM_ERR_NON_FINITE_OUTPUT;
    }

    /* Copy dataset for median calculation without mutating user input */
    st = pm_checked_mul_size(len, sizeof(double), &alloc_bytes);
    if (st != PM_OK) {
        pm_set_error(err, st, -1, -1, -1, "Dataset byte size overflowed.");
        return st;
    }
    sorted = (double *)malloc(alloc_bytes);
    if (sorted == NULL) {
        pm_set_error(err, PM_ERR_ALLOCATION_FAILED, -1, -1, -1, "Failed to allocate buffer for median sorting.");
        return PM_ERR_ALLOCATION_FAILED;
    }
    memcpy(sorted, values, alloc_bytes);
    qsort(sorted, len, sizeof(double), compare_finite_doubles);

    if ((len % 2u) == 1u) {
        median_val = sorted[len / 2u];
    } else {
        median_val = 0.5 * sorted[(len / 2u) - 1u] + 0.5 * sorted[len / 2u];
    }
    free(sorted);

    if (!isfinite(median_val)) {
        pm_set_error(err, PM_ERR_NON_FINITE_OUTPUT, -1, -1, -1, "Median value overflowed.");
        return PM_ERR_NON_FINITE_OUTPUT;
    }

    out_result->count = len;
    out_result->min = min_val;
    out_result->max = max_val;
    out_result->mean = mean;
    out_result->median = median_val;
    out_result->pop_variance = pop_var;
    out_result->pop_stddev = pop_sd;

    if (len >= 2u) {
        double sample_var = m2 / (double)(len - 1u);
        double sample_sd;
        if (sample_var < 0.0 && sample_var > -1e-18) {
            sample_var = 0.0;
        }
        sample_sd = sqrt(sample_var);
        if (!isfinite(sample_var) || !isfinite(sample_sd)) {
            pm_set_error(err, PM_ERR_NON_FINITE_OUTPUT, -1, -1, -1, "Sample variance/stddev overflowed.");
            return PM_ERR_NON_FINITE_OUTPUT;
        }
        out_result->sample_variance = sample_var;
        out_result->sample_stddev = sample_sd;
        out_result->sample_defined = 1;
        out_result->state = PM_STATE_VERIFIED;
        out_result->warning_message[0] = '\0';
    } else {
        out_result->sample_variance = 0.0;
        out_result->sample_stddev = 0.0;
        out_result->sample_defined = 0;
        out_result->state = PM_STATE_WARNING;
        snprintf(
            out_result->warning_message,
            sizeof(out_result->warning_message),
            "Sample variance and sample standard deviation are not defined for n < 2."
        );
    }

    return PM_OK;
}
