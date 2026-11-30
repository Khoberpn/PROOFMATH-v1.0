#include "proofmath/proofmath.h"
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int next_token(FILE *fp, char *buf, size_t cap) {
    int ch;
    size_t idx = 0u;
    while ((ch = fgetc(fp)) != EOF && isspace((unsigned char)ch)) {
    }
    if (ch == EOF) {
        return 0;
    }
    while (ch != EOF && !isspace((unsigned char)ch)) {
        if (idx + 1u < cap) {
            buf[idx++] = (char)ch;
        }
        ch = fgetc(fp);
    }
    buf[idx] = '\0';
    return 1;
}

static int read_size(FILE *fp, size_t *out_val) {
    char tok[64];
    char *endptr = NULL;
    unsigned long long v;
    if (!next_token(fp, tok, sizeof(tok))) {
        return 0;
    }
    v = strtoull(tok, &endptr, 10);
    if (endptr == tok || *endptr != '\0') {
        return 0;
    }
    *out_val = (size_t)v;
    return 1;
}

static int read_doubles(FILE *fp, size_t count, double **out_buf) {
    double *buf = (double *)malloc(count * sizeof(double));
    if (buf == NULL) {
        return 0;
    }
    for (size_t i = 0u; i < count; ++i) {
        char tok[128];
        char *endptr = NULL;
        if (!next_token(fp, tok, sizeof(tok))) {
            free(buf);
            return 0;
        }
        buf[i] = strtod(tok, &endptr);
        if (endptr == tok || *endptr != '\0') {
            free(buf);
            return 0;
        }
    }
    *out_buf = buf;
    return 1;
}

int main(int argc, char **argv) {
    char op[64];
    if (argc > 1 && strcmp(argv[1], "--version") == 0) {
        printf("{\"version\":\"%s\",\"buildId\":\"%s\",\"target\":\"%s\"}\n",
               pm_engine_version(), pm_engine_build_id(), pm_build_target());
        return 0;
    }

    if (!next_token(stdin, op, sizeof(op))) {
        return 2;
    }

    pm_error_detail_t err;
    pm_verification_state_t state = PM_STATE_FAILED;

    if (strcmp(op, "vector.dot") == 0 || strcmp(op, "vector.add") == 0 || strcmp(op, "vector.subtract") == 0) {
        size_t len_a = 0u, len_b = 0u;
        double *a = NULL, *b = NULL;
        if (!read_size(stdin, &len_a) || !read_size(stdin, &len_b)) return 2;
        if (!read_doubles(stdin, len_a, &a) || !read_doubles(stdin, len_b, &b)) {
            free(a);
            free(b);
            return 2;
        }
        if (strcmp(op, "vector.dot") == 0) {
            double s = 0.0;
            pm_status_t st = pm_vector_dot(a, len_a, b, len_b, &s, &state, &err);
            printf("{\"status\":%d,\"state\":%d,\"scalar\":%.17g}\n", (int)st, (int)state, s);
        } else {
            double *out = (double *)malloc(len_a * sizeof(double));
            pm_status_t st = (strcmp(op, "vector.add") == 0)
                ? pm_vector_add(a, len_a, b, len_b, out, len_a, &state, &err)
                : pm_vector_subtract(a, len_a, b, len_b, out, len_a, &state, &err);
            printf("{\"status\":%d,\"state\":%d,\"values\":[", (int)st, (int)state);
            if (st == PM_OK) {
                for (size_t i = 0u; i < len_a; ++i) {
                    printf("%s%.17g", i ? "," : "", out[i]);
                }
            }
            printf("]}\n");
            free(out);
        }
        free(a);
        free(b);
        return 0;
    }

    if (strcmp(op, "vector.norm") == 0) {
        size_t len_a = 0u;
        double *a = NULL;
        double s = 0.0;
        if (!read_size(stdin, &len_a) || !read_doubles(stdin, len_a, &a)) {
            free(a);
            return 2;
        }
        pm_status_t st = pm_vector_norm(a, len_a, &s, &state, &err);
        printf("{\"status\":%d,\"state\":%d,\"scalar\":%.17g}\n", (int)st, (int)state, s);
        free(a);
        return 0;
    }

    if (strcmp(op, "matrix.multiply") == 0) {
        size_t ar = 0u, ac = 0u, br = 0u, bc = 0u;
        double *a = NULL, *b = NULL, *out = NULL;
        if (!read_size(stdin, &ar) || !read_size(stdin, &ac) ||
            !read_size(stdin, &br) || !read_size(stdin, &bc)) return 2;
        if (!read_doubles(stdin, ar * ac, &a) || !read_doubles(stdin, br * bc, &b)) {
            free(a);
            free(b);
            return 2;
        }
        out = (double *)malloc(ar * bc * sizeof(double));
        pm_status_t st = pm_matrix_multiply(a, ar, ac, b, br, bc, out, ar * bc, &state, &err);
        printf("{\"status\":%d,\"state\":%d,\"values\":[", (int)st, (int)state);
        if (st == PM_OK) {
            for (size_t i = 0u; i < ar * bc; ++i) {
                printf("%s%.17g", i ? "," : "", out[i]);
            }
        }
        printf("]}\n");
        free(a);
        free(b);
        free(out);
        return 0;
    }

    if (strcmp(op, "matrix.transpose") == 0) {
        size_t r = 0u, c = 0u;
        double *a = NULL, *out = NULL;
        if (!read_size(stdin, &r) || !read_size(stdin, &c) || !read_doubles(stdin, r * c, &a)) {
            free(a);
            return 2;
        }
        out = (double *)malloc(r * c * sizeof(double));
        pm_status_t st = pm_matrix_transpose(a, r, c, out, r * c, &state, &err);
        printf("{\"status\":%d,\"state\":%d,\"values\":[", (int)st, (int)state);
        if (st == PM_OK) {
            for (size_t i = 0u; i < r * c; ++i) {
                printf("%s%.17g", i ? "," : "", out[i]);
            }
        }
        printf("]}\n");
        free(a);
        free(out);
        return 0;
    }

    if (strcmp(op, "linear.solve") == 0) {
        size_t n = 0u;
        double *a = NULL, *b = NULL, *x = NULL, *r = NULL;
        pm_linear_report_t report;
        if (!read_size(stdin, &n)) return 2;
        if (!read_doubles(stdin, n * n, &a) || !read_doubles(stdin, n, &b)) {
            free(a);
            free(b);
            return 2;
        }
        x = (double *)malloc(n * sizeof(double));
        r = (double *)malloc(n * sizeof(double));
        pm_status_t st = pm_solve_linear_system(a, n, n, b, n, NULL, x, n, r, n, &report, &err);
        printf("{\"status\":%d,\"state\":%d,\"normRInf\":%.17g,\"x\":[", (int)st, (int)report.state, report.norm_r_inf);
        if (st == PM_OK) {
            for (size_t i = 0u; i < n; ++i) {
                printf("%s%.17g", i ? "," : "", x[i]);
            }
        }
        printf("]}\n");
        free(a);
        free(b);
        free(x);
        free(r);
        return 0;
    }

    if (strcmp(op, "stats.describe") == 0) {
        size_t n = 0u;
        double *vals = NULL;
        pm_statistics_result_t res;
        if (!read_size(stdin, &n) || !read_doubles(stdin, n, &vals)) {
            free(vals);
            return 2;
        }
        pm_status_t st = pm_compute_statistics(vals, n, &res, &err);
        printf("{\"status\":%d,\"state\":%d,\"mean\":%.17g,\"median\":%.17g,\"popVar\":%.17g,\"sampleVar\":%.17g,\"sampleDefined\":%d}\n",
               (int)st, (int)res.state, res.mean, res.median, res.pop_variance, res.sample_variance, res.sample_defined);
        free(vals);
        return 0;
    }

    return 2;
}
