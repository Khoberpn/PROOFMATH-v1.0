# PROOFMATH v1.0 Numerical Methods & Contracts

## Floating-Point Representation

All numerical operations execute in the ISO C17 engine using `double` (`IEEE 754 binary64`). At startup (`pm_check_numeric_capabilities`), the engine verifies via `<float.h>`:
- `FLT_RADIX == 2`
- `DBL_MANT_DIG == 53`
- `DBL_MAX_EXP >= 1024`
- `DBL_MIN_EXP <= -1021`
- `sizeof(double) == 8`

Release and debug builds explicitly forbid unsafe fast-math compiler optimizations (`-fno-fast-math` on GCC/Clang/Emscripten, `/fp:precise` on MSVC).

## Algorithms by Operation Group

### 1. Vector Operations (`engine/src/vector.c`)
- **Addition / Subtraction** (`pm_vector_add`, `pm_vector_subtract`): Element-wise binary64 operations for `1 <= len <= 10,000` with explicit equal-length validation and output finiteness checks.
- **Dot Product** (`pm_vector_dot`): Uses **Neumaier compensated summation** (`sum`, compensation `c`) to mitigate catastrophic cancellation and rounding accumulation.
- **Euclidean Norm** (`pm_vector_norm`): Uses a **scaled sum-of-squares** formulation tracking running `scale` and `ssq` so large or tiny vector components avoid unnecessary intermediate overflow/underflow.

### 2. Matrix Operations (`engine/src/matrix.c`)
- **Addition / Subtraction / Transpose** (`pm_matrix_add`, `pm_matrix_subtract`, `pm_matrix_transpose`): Row-major dense layouts up to `128 × 128`, checking size arithmetic for `size_t` overflow and output elements for finiteness.
- **Multiplication** (`pm_matrix_multiply`): Requires `a_cols == b_rows` and accumulates inner products with Neumaier compensation.

### 3. Linear-System Solver & Verifier (`engine/src/linear_solver.c`, `engine/src/verification.c`)
- **Solver** (`pm_solve_linear_system`): Copies `A` and `b` into internal working buffers while preserving the originals unmodified. Uses Gaussian elimination with **partial pivoting** (largest absolute value in the active column) and back substitution.
- **Pivot Rules**:
  - `A_scale = ||A||∞` (maximum absolute row sum of original `A`).
  - Exact zero pivot returns `PM_ERR_SINGULAR_MATRIX` (`FAILED`).
  - Nonzero pivot with `|pivot| <= abs_pivot_tol + rel_pivot_tol * A_scale` sets `near_singular = 1` (`WARNING`; never labelled `VERIFIED`).
- **Independent Verification** (`pm_verify_linear_system`): Recomputes `r = b - A x` using the original unmodified `A` and `b`, computes `||r||∞`, `||A||∞`, `||x||∞`, `||b||∞`, and normwise backward error `||r||∞ / (||A||∞ ||x||∞ + ||b||∞)` (handling zero denominator explicitly without division by zero). Passes when `||r||∞ <= abs_res_tol + rel_res_tol * (||A||∞ ||x||∞ + ||b||∞)` and `near_singular == 0`.
- **Default Tolerances**: `abs_pivot_tol = 1e-14`, `rel_pivot_tol = 1e-12`, `abs_res_tol = 1e-12`, `rel_res_tol = 1e-10`.

### 4. Descriptive Statistics (`engine/src/statistics.c`)
- **Mean & Variance** (`pm_compute_statistics`): Uses **Welford's online algorithm** (`delta`, `mean`, `M2`) for `1 <= len <= 100,000`.
- **Median**: Copies input to a temporary buffer (never mutates caller data) and sorts using a non-subtracting comparator (`a < b ? -1 : a > b ? 1 : 0`).
- **Sample Variance / Std. Dev.**: Computed as `M2 / (n - 1)` only when `n >= 2`. For `n = 1`, `sample_defined = 0` and the UI displays `"not defined for n < 2"` with a `WARNING` verification state.
