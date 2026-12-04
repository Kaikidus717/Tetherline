# TETHERLINE sandbox service

## Provenance is fail-closed (execution gate)

At startup the service hashes all four required artifacts and compares them with the pinned
values in `sandbox/src/provenance.rs`. There are two distinct failure modes, and they behave
differently on purpose:

### 1. Missing or unreadable artifact: startup fails

`ArtifactSet::resolve()` returns an error when any required file cannot be stat'ed or read
(`inspect_artifact` -> `fs::metadata` / `fs::read`). `sandbox/src/main.rs` propagates that error
and exits **before binding the listener**, after logging `[tetherline-sandbox] fatal:
artifact preflight failed: ...` naming the failing artifact (never a secret). In this state the
process does not serve HTTP at all, so `/health` cannot answer. Hosting readiness checks will
observe a failed/absent process; the frontend treats that as "sandbox unavailable" and disables
every state-changing action.

Regression tests: `sandbox/src/provenance.rs`
`missing_artifact_any_of_four_fails_verification` and `unreadable_artifact_fails_verification`.

### 2. Readable artifact whose SHA-256 does not match: diagnosis-only mode

A readable but mismatched file is recorded as `matchesExpected: false` instead of an error. The
service starts and answers for diagnosis:

- startup logs `ERROR artifact hash mismatch: <name> sha256=<actual> expected=<pinned>` and
  `ERROR provenance invalid: ...`;
- `GET /health` returns `"ok": false` and `"executionReady": false` plus per-artifact
  `sha256` / `expectedSha256` / `matchesExpected`;
- `POST /session` returns `503 provenance_invalid` — no session can be created, so no execution
  path exists while provenance is invalid;
- the startup VM probe is skipped (it only runs when every artifact verifies).

Regression tests: `sandbox/src/provenance.rs`
`incorrect_hash_is_recorded_and_gate_stays_closed`, and
`session_creation_is_rejected_when_provenance_is_invalid` in `sandbox/tests/api.rs` (falsifies one
verification flag on the real artifact set; no production hash is changed).

## Frontend contract

`executionReady` is a **required boolean** in the `zHealth` schema. A response that omits it or
sends a non-boolean fails schema parsing, which is treated as a failed health check:

- session creation is disabled while health is loading, on error, or unless
  `executionReady === true` (both the Overview connect panel and both `TerminalEmpty` buttons);
- Execute controls stay disabled with an explicit reason for each state (`checking readiness`,
  `sandbox unavailable`, `provenance invalid`);
- both Overview and Execute render a "Sandbox provenance invalid" state when the sandbox
  reports `executionReady === false`;
- the backend remains the enforcement boundary: even a caller that ignores the UI receives
  `503 provenance_invalid` from `POST /session`.

A serving HTTP process is therefore never presented as a verified execution environment.
Tests: `web/tests/readiness-gate.test.tsx` and the sandbox API tests above.
