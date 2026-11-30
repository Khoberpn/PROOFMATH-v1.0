# PROOFMATH File Format & Integrity Specification (v1.0)

Exported run records use the `.proofmath.json` extension and conform to [proofmath-run.schema.json](../web/src/schemas/proofmath-run.schema.json).

## Top-Level Structure

- `format`: Always `"proofmath-run"`.
- `schemaVersion`: `"1.0"`. Unknown major versions are rejected on import.
- `run`: Run UUID, user-editable `name` and `note`, optional `experimentId`, browser environment UTC ISO-8601 `createdAt`, `appVersion`, `engineVersion`, `engineBuildId`, `target` (`"wasm"` or `"native"`), `runtimeInfo`, `operationId`, `algorithmId`, `algorithmVersion`, and optional metadata-only `label` and `unit`.
- `input`: Normalized inputs (`vector-pair`, `vector-single`, `matrix-pair`, `matrix-single`, `linear-system`, or `statistics`). Non-finite numbers (`NaN`, `Infinity`) are forbidden.
- `parameters`: Solver tolerances or CSV import configuration (`hasHeader`, `skipBlankRows`, `selectedColumn`).
- `result`: Full-precision binary64 computation output.
- `verification`: Verification `state` (`VERIFIED`, `WARNING`, `FAILED`, `NOT_APPLICABLE`), summary, warnings, individual check items, and linear-system norm/residual evidence when applicable.
- `integrity`:
  - `canonicalization`: `"RFC8785-JCS"`
  - `hashAlgorithm`: `"SHA-256"`
  - `inputFingerprint`: SHA-256 hex digest of RFC 8785 canonical `{ operationId, algorithmId, algorithmVersion, input, parameters }`
  - `payloadHash`: SHA-256 hex digest of RFC 8785 canonical run record excluding `integrity.payloadHash`

## Integrity Workflow & Limitations

1. Canonicalization and hashing rely strictly on the browser **Web Crypto API** (`crypto.subtle.digest`). If Web Crypto is unavailable (non-secure HTTP origins other than `localhost`), integrity export/import is disabled with an explanation rather than falling back to an improvised hash.
2. On import, PROOFMATH validates format, schema version, numeric finiteness, array size limits, `inputFingerprint`, and `payloadHash`. Any mismatch reports **"Integrity check failed"**.
3. Checksums verify integrity relative to the stored digest; they are not digital signatures and do not establish provenance or truth of the input data.
