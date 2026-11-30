# PROOFMATH v1.0 — Product Requirements Baseline

This repository implements the approved **PROOFMATH v1.0** Product Requirements Document ("VERIFIABLE NUMERICAL COMPUTATION WORKBENCH", 1 December 2026).

Key architectural commitments:
- **ISO C17 Numerical Engine** (`engine/`): Owns all vector, matrix, linear-system solver, descriptive statistics, and verification computations without unsafe fast-math transformations.
- **WebAssembly + Web Worker** (`web/src/wasm/`, `web/src/workers/`): Compiles the C17 engine via Emscripten and executes numerical work off the main UI thread.
- **Scientific Instrument UI** (`web/src/`): Provides Overview, Workbench, Experiments, Run History, Verification, and Settings screens with light/dark/system themes, accessible controls, and strict input validation.
- **Reproducibility & Integrity** (`web/src/schemas/`, `web/src/storage/`): Persists run records locally in IndexedDB and supports `.proofmath.json` export/import verified with RFC 8785 JCS and Web Crypto SHA-256.
