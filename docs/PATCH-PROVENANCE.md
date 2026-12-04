# TETHERLINE sandbox service

## Provenance is fail-closed (execution gate)

At startup the service hashes all four required artifacts and compares them with the pinned
values in `sandbox/src/provenance.rs`. If any file is missing, unreadable, or mismatched:

- startup logs `ERROR artifact hash mismatch` and `ERROR provenance invalid`;
- `GET /health` still answers (for diagnosis) with `"ok": false` and
  `"executionReady": false` plus per-artifact `sha256` / `expectedSha256` / `matchesExpected`;
- `POST /session` returns `503 provenance_invalid` — no session can be created, so no
  execution can occur until every artifact verifies.

The frontend treats `executionReady === false` as a hard gate: session creation is disabled and
an explicit "Sandbox provenance invalid" state is shown. A serving process is never presented as
a verified execution environment.

Regression coverage: `sandbox/src/provenance.rs` unit tests (all-correct, each of the four
missing cases, wrong hash, unreadable file) and
`session_creation_is_rejected_when_provenance_is_invalid` in `sandbox/tests/api.rs`.

