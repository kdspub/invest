# Screen Extraction Phases 12–16 Implementation Plan

> **For agentic workers:** Execute task-by-task inline on `feat/time-weight-and-parent-allocation`. Keep each screen extraction in its own verified commit; stop immediately at the first failed or unavailable required check.

**Goal:** Complete the sequential screen extractions for S13–S17/admin users and perform the final project verification without changing runtime behavior.

**Architecture:** Keep all React state, effects, derived values, and shared callbacks in `App.tsx`; move only screen JSX and its existing `REPORT_OPTIONS` data where specified into typed-prop components. Capture the existing S13 browser behavior on the fixture-backed isolated test database before extracting it, then replay and compare after extraction.

**Tech Stack:** React, TypeScript, Vite, Vitest, Playwright, Django/pytest, Browse browser.

**Spec:** `HANDOFF_PHASE_11_TO_16.md`, `SPLIT_PLAN.md` §§6–9, `docs/phase12_zakat_comparison_scenario.md`.

## Global Constraints

- Preserve JSX, event handlers, element ordering, classes, IDs, text, conditions, and API call/refetch order verbatim.
- Keep all 126 `useState` values, four `useEffect` hooks (including duplicate `kds-auth-expired` listener), derivations, and shared functions in `App.tsx`; use typed props and add no new `any`.
- Do not change backend, calculations, tests, or unrelated behavior; log any discovered issue without fixing it.
- Any reset/import/browser financial operation must assert both configured DB and `SELECT current_database()` are `kds_group_split_test`; never modify `kds_group` or the fixture.
- For each phase: capture the before state, extract, reset and replay the same scenario, compare payloads/results/UI, run required checks, then commit that phase separately. Stop without committing the current phase if any mandatory check fails or is unavailable.
- Final checks include frontend tests/build/E2E, backend pytest against `kds_group_split_test`, full reference comparison at `2026-11-27T12:00:00Z`, and browser checks for admin and effort partner at desktop `1280x800` and mobile `390x844`.

## Review Focus

- S13 calculation/advance/approval request and response order: record and compare actual network exchanges before and after extraction.
- Role-specific visibility and controls: inspect admin and effort-partner views at both required viewport sizes.
- Screen-specific handlers and refetches: ensure extracted components call the same passed callbacks in the same order.
- Reports option values/order and export payloads: pin them to the existing source before and after phase 13.
- Final shared-shell behavior: retain duplicated auth-expiry listener and verify all routes/screens without opportunistic cleanup.

---

### Task 0: Commit already-approved documentation

**Files:** `SPLIT_PLAN.md`, `docs/phase12_zakat_comparison_scenario.md`.

- [ ] Verify only these intended documentation changes are staged, inspect the diff, and run `git diff --check`.
- [ ] Commit as `docs: record phase 12 zakat scenario and notes`.
- [ ] Verify clean `git status` before any code work.

### Task 1: Phase 12 — S13 ZakatScreen

**Files:** Create `frontend/src/screens/zakat/ZakatScreen.tsx`; modify `frontend/src/App.tsx`; update the S13 scenario document with actual baseline evidence.

- [ ] Verify fixture state on `kds_group_split_test`; collect pre-extraction desktop/mobile screen evidence, API exchanges and payloads for 2027 calculation, approval, and advance scenario, plus required consistency checks. Record exact outcomes; do not claim baseline equivalence without evidence.
- [ ] Add the component with typed props matching only the state/setters/callbacks currently referenced by the S13 JSX; relocate JSX verbatim.
- [ ] Run focused frontend tests/typecheck/build and replay the identical browser scenario after reset; compare UI and network results exactly.
- [ ] Run the phase-required frontend/backend/reference/browser checks; commit `refactor(screens): extract S13 ZakatScreen` only if all pass.

### Task 2: Phase 13 — S14 ReportsScreen

**Files:** Create `frontend/src/screens/reports/ReportsScreen.tsx`; modify `frontend/src/App.tsx`.

- [ ] Capture current S14 values and report/export behavior from source and browser.
- [ ] Move `REPORT_OPTIONS` and S14 JSX verbatim, preserving typed props and API order.
- [ ] Run focused tests/build, replay and compare the report browser behavior, then all mandatory phase checks.
- [ ] Commit `refactor(screens): extract S14 ReportsScreen` only after all checks pass.

### Task 3: Phase 14 — S15 AuditLogScreen

**Files:** Create `frontend/src/screens/audit/AuditLogScreen.tsx`; modify `frontend/src/App.tsx`.

- [ ] Capture existing audit log and comparison view behavior.
- [ ] Extract S15 JSX verbatim with typed props; do not change audit API behavior.
- [ ] Run focused tests/build, browser comparison, and all mandatory phase checks.
- [ ] Commit `refactor(screens): extract S15 AuditLogScreen` only after all checks pass.

### Task 4: Phase 15 — S16, S17, Admin Users

**Files:** Create `frontend/src/screens/admin/AdminSettingsScreen.tsx`, `AdminImportScreen.tsx`, `AdminUsersScreen.tsx`; modify `frontend/src/App.tsx`.

- [ ] Capture baseline admin settings, import, and user-management interactions, including request payloads.
- [ ] Extract each screen JSX verbatim into its own typed-prop component; retain all state and callbacks in `App.tsx`.
- [ ] Run focused tests/build and compare each interaction at the supported admin views; also verify effort-partner authorization/presentation.
- [ ] Run all mandatory phase checks, then commit `refactor(screens): extract S16, S17, and Admin Users screens` only if successful.

### Task 5: Phase 16 — Final verification

**Files:** No product-code changes; amend only verification records if the project calls for them.

- [ ] Restore the fixture in `kds_group_split_test` after checking both DB identity values; freeze date externally at `2026-11-27T12:00:00Z`.
- [ ] Run frontend `npm test`, `npm run build`, `npm run test:e2e`; preserve/restore `frontend/tsconfig.tsbuildinfo` as required. Run backend `POSTGRES_DB=kds_group_split_test python -m pytest`.
- [ ] Run full reference comparison and browser verification for admin and effort partner at `1280x800` and `390x844`.
- [ ] If any mandatory check is unavailable or differs, stop without a completion tag. Otherwise create `refactor-split-completed` and verify clean `git status`.

## Stop Conditions

If before-extraction S13 evidence cannot be collected, do not extract S13. If any phase's test, reference comparison, browser inspection, DB guard, or required role/viewport check fails or is unavailable, stop at that phase, leave earlier verified commits intact, do not commit the current phase, and report the exact evidence and DB disposition. Do not proceed to the next phase or start any out-of-scope phase.
