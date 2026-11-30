# PROOFMATH v1.0 — Verifiable Numerical Computation Workbench

> **Product North Star:** *A numerical result should carry its method, assumptions, configuration, and verification evidence with it.*

PROOFMATH is a local-first numerical computation workbench built around a reusable numerical engine written in **ISO C17**, compiled to **WebAssembly** via Emscripten, executed off the main UI thread inside a **Web Worker**, and surfaced through a **React + TypeScript** scientific instrument interface with precision SVG mathematical visualizations.

Every computation preserves its normalized inputs, algorithm identifier and version, solver tolerances, engine build metadata, full-precision IEEE 754 `binary64` outputs, and verification checks—and can be exported as a self-contained `.proofmath.json` reproducibility record protected by **RFC 8785 JSON Canonicalization Scheme (JCS)** and **Web Crypto SHA-256**.

---

## Table of Contents

- [Core Principles & Scope](#core-principles--scope)
- [Capabilities (v1.0)](#capabilities-v10)
- [Mathematical Plots & Scientific Instrument UI](#mathematical-plots--scientific-instrument-ui)
- [Architecture](#architecture)
- [Repository Structure](#repository-structure)
- [Verification Model & Result States](#verification-model--result-states)
- [C17 Public Engine API](#c17-public-engine-api)
- [Reproducibility Record Format (`.proofmath.json`)](#reproducibility-record-format-proofmathjson)
- [Build & Development Guide](#build--development-guide)
- [Testing & Parity Verification](#testing--parity-verification)
- [Known Limitations & Honest Boundaries](#known-limitations--honest-boundaries)
- [License](#license)

---

## Core Principles & Scope

1. **C17 is the computational authority.** All vector, matrix, linear-system, statistical, and residual verification routines execute inside the ISO C17 engine (`engine/`). TypeScript handles UI state, strict input/CSV parsing, metadata serialization, IndexedDB persistence, and Web Worker orchestration—never silent numerical reimplementation.
2. **Evidence before claims.** Every completed run records the checks actually executed and their exact thresholds. An unverified or near-singular output is never labelled `VERIFIED`.
3. **Predictable failure.** Empty inputs, dimension mismatches, ragged matrices, `NaN`/`Infinity`, singular matrices, overflow, invalid tolerances, and checksum mismatches return explicit, localized errors.
4. **Local-first privacy.** Inputs, experiments, and run history remain in browser **IndexedDB** (`proofmath-workbench-db`). No computation data is sent to any remote server.
5. **Strict floating-point hygiene.** Compiled with `-std=c17 -fno-fast-math` (GCC/Clang/Emscripten) and `/std:c17 /fp:precise` (MSVC), with startup `<float.h>` validation verifying IEEE 754 `binary64` characteristics (`FLT_RADIX == 2`, `DBL_MANT_DIG == 53`, `DBL_MAX_EXP >= 1024`, `DBL_MIN_EXP <= -1021`, `sizeof(double) == 8`).

---

## Capabilities (v1.0)

| Group | Operations | Numerical Method & Constraints |
|---|---|---|
| **Vector** | Addition (`A + B`), Subtraction (`A - B`), Dot Product (`A · B`), Euclidean 2-Norm (`‖A‖₂`) | Lengths `1..10,000`; equal lengths enforced; **Neumaier compensated summation** for dot products; **scaled sum-of-squares** (`scale * sqrt(ssq)`) for 2-norm to prevent avoidable overflow/underflow. |
| **Matrix** | Addition (`A + B`), Subtraction (`A - B`), Multiplication (`A × B`), Transpose (`Aᵀ`) | Dimensions `1..128` per axis; rectangular check (ragged rows rejected); `A.cols == B.rows` for multiplication; Neumaier inner accumulation; `size_t` overflow & output finiteness checks. |
| **Linear System** | Solve `A x = b` | Square `A` (`1..128`) and vector `b` of length `n`. **Gaussian elimination with partial pivoting** on internal working copies while preserving original `A` and `b` for independent residual verification `r = b - A x`. |
| **Statistics** | Count, Min, Max, Mean, Median, Population Variance/Std. Dev., Sample Variance/Std. Dev. | Datasets `1..100,000` finite values. **Welford's online algorithm** for mean & variance; non-mutating copied array sorted with a non-subtracting comparator for median. Sample metrics marked undefined when `n < 2`. |
| **CSV Import** | Comma-separated numeric column extraction | Files up to `25 MB` and `100,000` data rows; RFC 4180 quote handling; optional header row; column selector; explicit `skip blank rows` policy (off by default); preview table and exact row/column error reporting. |

---

## Mathematical Plots & Scientific Instrument UI

Every computed run renders a **precision SVG mathematical plot** directly from the C17 engine's verified inputs and outputs (`web/src/components/MathPlot.tsx`):

- **2D Vectors (`n = 2`)**: Cartesian coordinate plane with axes, tick grid, vector arrows `A` and `B`, tip-to-tail resultant guide for `A + B`, orthogonal projection for `A · B`, and radius circle `r = ‖A‖₂` for Euclidean norm.
- **N-D Vectors (`n ≠ 2`)**: Component-by-component stem plot comparing `A[i]`, `B[i]`, and `Result[i]` against the zero baseline.
- **Matrices**: Signed diverging heatmap (`+` teal, `−` crimson, `0` neutral) plus a **2×2 Unit Square Linear Transformation Map** for 2×2 matrix multiplication.
- **Linear Systems (`A x = b`)**:
  - For `2 × 2` systems: Geometric line intersection plot of both row equations and computed intersection `x*` (or parallel/non-unique geometry on singular failure).
  - For all dimensions: Equation-by-equation residual bar chart `|r[i]|` on a `log₁₀` scale against the configured residual threshold line.
- **Descriptive Statistics**: Frequency histogram overlaid with `mean (μ)`, `median`, and `μ ± 1σ` band.

### Application Screens

- **Overview**: 3-step workflow guide, quick-start operation cards with example formulas, live C17 engine status & `<float.h>` capability readout, local-first storage summary, and recent runs (strictly empty until first computation).
- **Workbench**: 5:7 split workspace with formula/purpose guide, vector/matrix grid & paste editors, CSV importer, educational static fixtures, collapsible solver tolerances, and tabbed output (`Result` + plot, `Method`, `Verification`, `Raw Data`).
- **Experiments**: Organize runs into named experiments and compare any two compatible runs (reporting input fingerprint equality, engine build differences, verification states, and element-wise absolute & relative differences).
- **Run History**: Search by name/ID/note, filter by operation/verification state/date, sort newest/oldest, reopen, duplicate, export `.proofmath.json`, import & revalidate records, and delete with confirmation.
- **Verification**: State glossary, honest mathematical/cryptographic boundaries, latest run check breakdown, and a standalone `.proofmath.json` integrity inspector.
- **Settings**: Light / Dark / System theme, presentation-only number precision (`decimal` / `significant`, `1–17` digits, scientific notation), default solver tolerances, local archive export, clear local data, and About metadata.

---

## Architecture

```
User (React 18 + TypeScript UI)
  │  validated, normalized inputs (CSV/matrix/vector parsers)
  ▼
Dedicated Web Worker (web/src/workers/numerical.worker.ts)
  │  Emscripten ES6 WASM module + explicit heap alloc/free bridge
  ▼
ISO C17 Numerical Engine (engine/)
  ├── core/ (status, validation, IEEE 754 binary64 capability check)
  ├── vector.c
  ├── matrix.c
  ├── linear_solver.c
  ├── verification.c (independent r = b - Ax & backward error)
  ├── statistics.c (Welford + non-mutating median)
  └── wasm_bridge.c
  │
  ▼
Structured Result + Verification Report
  ├── Result & Mathematical SVG Plots
  ├── IndexedDB Persistence (runs, experiments, settings)
  └── Self-contained .proofmath.json (RFC 8785 JCS + Web Crypto SHA-256)
```

---

## Repository Structure

```text
proofmath/
├── CMakeLists.txt                  # Native C17 + Emscripten WASM build definitions
├── CMakePresets.json               # native-debug, native-release, wasm-release presets
├── LICENSE                         # MIT License
├── README.md
├── .github/workflows/ci.yml        # Linux ASan/UBSan CTest + Emscripten + Vitest + Parity CI
├── docs/
│   ├── PRD.md                      # Approved v1.0 baseline summary
│   ├── NUMERICAL_METHODS.md        # Algorithms, tolerances, binary64 guarantees
│   ├── FILE_FORMAT.md              # .proofmath.json schema & JCS integrity spec
│   └── TESTING.md                  # Unit, integration, and parity test coverage
├── engine/
│   ├── include/proofmath/
│   │   ├── proofmath.h             # Documented public C17 API
│   │   └── version.h               # Version, limits, default tolerances
│   ├── src/
│   │   ├── core/                   # status.c, validation.c, numeric_capabilities.c, internal.h
│   │   ├── vector.c
│   │   ├── matrix.c
│   │   ├── linear_solver.c
│   │   ├── statistics.c
│   │   ├── verification.c
│   │   └── wasm_bridge.c
│   └── tests/                      # test_validation, test_vector, test_matrix,
│                                   # test_linear_solver, test_statistics, test_integration, cli_runner
├── fixtures/
│   ├── valid/                      # Shared JSON fixtures (PRD Section 14.1)
│   └── invalid/                    # Mismatch, singular, non-finite, ragged CSV fixtures
└── web/
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig.json
    ├── src/
    │   ├── app/                    # App shell, navigation, theme, worker lifecycle
    │   ├── components/             # MathPlot, StatusBadge, ConfirmDialog, download
    │   ├── features/               # overview, workbench, experiments, history, verification, settings
    │   ├── schemas/                # types, JSON schema, RFC 8785 JCS, CSV parser, examples
    │   ├── storage/                # IndexedDB persistence
    │   ├── styles/                 # Scientific Instrument light/dark design tokens
    │   ├── wasm/                   # Typed WASM adapter + generated Emscripten artifacts
    │   └── workers/                # Web Worker & Promise client
    └── tests/
        ├── unit/                   # CSV parser & RFC 8785 JCS integrity tests
        ├── integration/            # WASM C17 fixture tests & full UI E2E tests
        └── parity/                 # Native CLI vs WASM parity verification script
```

---

## Verification Model & Result States

| State | Meaning |
|---|---|
| `VERIFIED` | All applicable checks passed within displayed criteria (shape, finiteness, and for linear systems, pivot stability + residual bound `‖r‖∞ ≤ abs_tol + rel_tol × (‖A‖∞‖x‖∞ + ‖b‖∞)`). |
| `WARNING` | A numerical result was produced, but an explicit limitation applies (near-singular pivot `|pivot| ≤ abs_pivot_tol + rel_pivot_tol × ‖A‖∞`, residual threshold exceeded, or sample variance undefined for `n < 2`). |
| `FAILED` | No valid result could be returned (dimension mismatch, singular zero-pivot matrix, non-finite input/overflow, or failed `.proofmath.json` checksum). |
| `NOT_APPLICABLE` | A specific check does not apply to that operation (e.g., linear residual verification for vector addition). |

Default configurable linear solver settings:
- `abs_pivot_tol = 1e-14`
- `rel_pivot_tol = 1e-12`
- `abs_res_tol = 1e-12`
- `rel_res_tol = 1e-10`

---

## C17 Public Engine API

Declared in [engine/include/proofmath/proofmath.h](engine/include/proofmath/proofmath.h):

- **Capabilities & Metadata**: `pm_engine_version`, `pm_engine_build_id`, `pm_build_target`, `pm_status_string`, `pm_check_numeric_capabilities`, `pm_default_linear_tolerances`
- **Vectors**: `pm_vector_add`, `pm_vector_subtract`, `pm_vector_dot`, `pm_vector_norm`
- **Matrices**: `pm_matrix_add`, `pm_matrix_subtract`, `pm_matrix_multiply`, `pm_matrix_transpose`
- **Linear Systems & Verification**: `pm_solve_linear_system`, `pm_verify_linear_system`
- **Statistics**: `pm_compute_statistics`

---

## Reproducibility Record Format (`.proofmath.json`)

Schema defined in [web/src/schemas/proofmath-run.schema.json](web/src/schemas/proofmath-run.schema.json):

- `format`: `"proofmath-run"`, `schemaVersion`: `"1.0"`
- `run`: UUID, name, note, optional `experimentId`, browser UTC timestamp, `appVersion`, `engineVersion`, `engineBuildId`, `target`, `runtimeInfo`, `operationId`, `algorithmId`, `algorithmVersion`, optional `label` and `unit`
- `input`, `parameters`, `result`, `verification`
- `integrity`:
  - `canonicalization`: `"RFC8785-JCS"`
  - `hashAlgorithm`: `"SHA-256"`
  - `inputFingerprint`: SHA-256 over JCS-canonicalized `{ operationId, algorithmId, algorithmVersion, input, parameters }`
  - `payloadHash`: SHA-256 over JCS-canonicalized record excluding `integrity.payloadHash`

---

## Build & Development Guide

### Prerequisites

- **Native C17**: CMake `>= 3.20` and a C17 compiler (GCC, Clang, or MSVC Build Tools 2022/2026)
- **WebAssembly**: [Emscripten SDK (`emsdk`)](https://emscripten.org/docs/getting_started/downloads.html)
- **Frontend**: Node.js `>= 20` and npm

### 1. Build & Test Native C17 Engine

```bash
cmake -S . -B build -DBUILD_TESTING=ON -DCMAKE_BUILD_TYPE=Debug
cmake --build build --config Debug
ctest --test-dir build -C Debug --output-on-failure
```

### 2. Compile C17 Engine to WebAssembly

Activate `emsdk` (`source ./emsdk_env.sh` on Linux/macOS or `emsdk_env.bat` on Windows), then:

```bash
emcmake cmake -S . -B build-wasm -DPROOFMATH_BUILD_WASM=ON -DCMAKE_BUILD_TYPE=Release
cmake --build build-wasm --config Release
```

CMake outputs `proofmath_engine.js` and `proofmath_engine.wasm` directly into `web/src/wasm/generated/`.

### 3. Run the Web Application

```bash
cd web
npm install
npm run dev
```

Production build & preview:

```bash
npm run build
npm run preview
```

---

## Testing & Parity Verification

Run all frontend & cross-target verification scripts from `web/`:

```bash
npm run typecheck      # Strict TypeScript check
npm run lint           # ESLint across src/ and tests/
npm test               # Vitest unit, WASM integration, and UI workflow tests
npm run test:parity    # Cross-check native C17 CLI vs WASM across fixtures/
```

---

## Known Limitations & Honest Boundaries

- **Not a formal proof or CAS**: PROOFMATH is a numerical binary64 workbench, not a symbolic algebra system or machine-checked theorem prover.
- **Residual vs. forward error**: For ill-conditioned matrices, a small residual `‖b - Ax‖∞` and small backward error do not guarantee a small forward error `‖x - x_exact‖`.
- **Checksums are not signatures**: SHA-256 digests detect accidental corruption or modification relative to the stored hash, not authorship or input veracity.
- **Secure context for Web Crypto**: `.proofmath.json` integrity hashing requires `https://` or `http://localhost`; in non-secure origins, integrity export/import is explicitly disabled without fallback.

---

## License

MIT — see [LICENSE](LICENSE).
