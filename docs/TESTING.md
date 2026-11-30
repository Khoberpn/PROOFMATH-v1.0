# PROOFMATH Testing & Verification Guide

## Test Layers

1. **C17 Unit & Integration Tests (`engine/tests/`)**
   - `test_validation.c`: Binary64 capability checks, null pointers, empty/oversized limits, buffer capacity guards, `NaN`/`Infinity` detection, invalid tolerances.
   - `test_vector.c`: PRD fixtures (`[1,2,3]·[4,5,6]=32`, `||[3,4]||=5`), scaled norm overflow avoidance, compensated dot cancellation, length mismatches, overflow checks.
   - `test_matrix.c`: PRD fixtures (`[[1,2],[3,4]]×[[5,6],[7,8]]`, `2×3` transpose), incompatible multiplication dimensions, overflow checks.
   - `test_linear_solver.c`: PRD fixtures (`2×2` solve, singular `[[1,2],[2,4]]`), partial pivoting with zero diagonal, near-singular `WARNING`, zero-RHS scale handling.
   - `test_statistics.c`: PRD fixtures (`[2,4,4,4,5,5,7,9]`, singleton `[7]`), non-mutation of caller input array, odd-count median.
   - `test_integration.c`: `128×128` matrix product, `64×64` linear system solve + residual verification, `100,000`-element statistics.

2. **Frontend Unit & WASM Integration Tests (`web/tests/`)**
   - `tests/unit/csvParser.test.ts`: Quoted CSV parsing, blank-row policy, malformed quote row/column diagnostics, ragged matrix rows, `NaN`/`Infinity` rejection.
   - `tests/unit/jcsAndIntegrity.test.ts`: RFC 8785 canonicalization, `.proofmath.json` round-trip checksum verification, tamper detection, major schema rejection.
   - `tests/integration/wasmEngine.test.ts`: Executes PRD Section 14.1 fixtures directly against the compiled Emscripten WebAssembly module.
   - `tests/integration/appWorkflow.test.tsx`: End-to-end UI flow from empty Overview through Workbench computation, Verification inspection, Run History, and theme switching.

3. **Native / WebAssembly Parity Tests (`web/tests/parity/native-wasm-parity.mjs`)**
   - Runs shared JSON fixtures in `fixtures/valid/` and `fixtures/invalid/` through both `proofmath_cli_runner` (native C17) and `proofmath_engine.js` (WASM C17), verifying matching status codes, verification states, and numerical outputs within `1e-12` tolerance.
