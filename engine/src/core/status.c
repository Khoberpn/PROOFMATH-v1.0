#include "core/internal.h"
#include <stdarg.h>
#include <stdio.h>

const char *pm_engine_version(void) {
    return PROOFMATH_VERSION_STRING;
}

const char *pm_engine_build_id(void) {
    return PROOFMATH_ENGINE_BUILD_ID;
}

const char *pm_build_target(void) {
    return PROOFMATH_BUILD_TARGET;
}

const char *pm_status_string(pm_status_t status) {
    switch (status) {
        case PM_OK:
            return "OK";
        case PM_ERR_NULL_POINTER:
            return "Null pointer argument";
        case PM_ERR_INVALID_DIMENSION:
            return "Invalid dimension or length";
        case PM_ERR_DIMENSION_MISMATCH:
            return "Dimension mismatch";
        case PM_ERR_NON_FINITE_INPUT:
            return "Non-finite input value (NaN or Infinity)";
        case PM_ERR_NON_FINITE_OUTPUT:
            return "Numeric overflow or non-finite output";
        case PM_ERR_SINGULAR_MATRIX:
            return "Singular matrix (zero pivot encountered)";
        case PM_ERR_INVALID_TOLERANCE:
            return "Invalid tolerance configuration";
        case PM_ERR_ALLOCATION_FAILED:
            return "Memory allocation failed";
        case PM_ERR_SIZE_OVERFLOW:
            return "Size arithmetic overflow";
        case PM_ERR_UNSUPPORTED_ENV:
            return "Unsupported floating-point environment";
        case PM_ERR_BUFFER_TOO_SMALL:
            return "Caller output buffer capacity is too small";
        default:
            return "Unknown status code";
    }
}

void pm_clear_error(pm_error_detail_t *err) {
    if (err == NULL) {
        return;
    }
    err->status = PM_OK;
    err->row = -1;
    err->col = -1;
    err->index = -1;
    err->message[0] = '\0';
}

void pm_set_error(
    pm_error_detail_t *err,
    pm_status_t status,
    int row,
    int col,
    int index,
    const char *fmt,
    ...
) {
    va_list args;
    if (err == NULL) {
        return;
    }
    err->status = status;
    err->row = row;
    err->col = col;
    err->index = index;
    if (fmt == NULL) {
        snprintf(err->message, sizeof(err->message), "%s", pm_status_string(status));
        return;
    }
    va_start(args, fmt);
    vsnprintf(err->message, sizeof(err->message), fmt, args);
    va_end(args);
}
