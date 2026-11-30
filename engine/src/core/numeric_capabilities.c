#include "core/internal.h"
#include <float.h>
#include <stdio.h>

pm_status_t pm_check_numeric_capabilities(pm_numeric_capabilities_t *out_cap) {
    int supported;
    if (out_cap == NULL) {
        return PM_ERR_NULL_POINTER;
    }

    out_cap->radix = FLT_RADIX;
    out_cap->mant_dig = DBL_MANT_DIG;
    out_cap->max_exp = DBL_MAX_EXP;
    out_cap->min_exp = DBL_MIN_EXP;
    out_cap->sizeof_double = sizeof(double);

    supported = (FLT_RADIX == 2) &&
                (DBL_MANT_DIG == 53) &&
                (DBL_MAX_EXP >= 1024) &&
                (DBL_MIN_EXP <= -1021) &&
                (sizeof(double) == 8u);

    out_cap->supported = supported ? 1 : 0;

    if (supported) {
        snprintf(
            out_cap->summary,
            sizeof(out_cap->summary),
            "IEEE 754 binary64 compatible (radix=%d, mant_dig=%d, max_exp=%d, min_exp=%d, sizeof(double)=%zu).",
            out_cap->radix,
            out_cap->mant_dig,
            out_cap->max_exp,
            out_cap->min_exp,
            out_cap->sizeof_double
        );
        return PM_OK;
    }

    snprintf(
        out_cap->summary,
        sizeof(out_cap->summary),
        "Unsupported floating-point environment (radix=%d, mant_dig=%d, max_exp=%d, min_exp=%d, sizeof(double)=%zu).",
        out_cap->radix,
        out_cap->mant_dig,
        out_cap->max_exp,
        out_cap->min_exp,
        out_cap->sizeof_double
    );
    return PM_ERR_UNSUPPORTED_ENV;
}
