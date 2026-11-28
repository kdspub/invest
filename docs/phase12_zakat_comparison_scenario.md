# Phase 12 S13 behavior-comparison scenario

- Scenario finalized: 2026-11-29.
- Fixed comparison date: `2026-11-27T12:00:00Z` per `SPLIT_PLAN.md` §9.2. Initial service exploration used runtime time and is not baseline comparison evidence.
- Database allowed: `kds_group_split_test` only; assert `SELECT current_database()` immediately before every reset.
- Fixture: `backups/pre_ux_impl_backup.json`, loaded unchanged. No fixture edits.
- Fiscal year: 2027 (`2027-01-01` through `2027-12-31`), no approved zakat calculation before the scenario.
- Rules: existing rules only. Nisab `12,000,000` (v2, effective `2027-01-01`); zakat rate `0.026` (v1). No rules added, copied, or changed.
- Capital event: participation 1 (Ahmed), `30,000,000.00`, effective `2027-01-01`, via `add_capital`, split equally over all five subsidiaries founded by year end (ids 2–6; `6,000,000.00` each). The service linked each allocation to participation 1 and source movement 6. Company `is_active` values were not changed.
- Budgets: all five subsidiaries (ids 2–6); W4 path via `create_budget`, `update_manual_budget_line`, `submit_budget`, and `approve_budget` using admin. Set manual `cash_treasury` to the derived allocated-capital amount when editing. Existing 2027 draft/submitted fixture budget was retained and completed by the same W4 services. All five ended approved. Resulting values were not uniformly zero because the fixture contains earlier capital allocations: subsidiary 2 capital/cash `7,100,000.00`, result `-85,000.00`; subsidiary 3 `6,500,000.00`, result `-89,982.47`; subsidiary 4 `6,000,000.00`, result `0.00`; subsidiary 5 `6,000,000.00`, result `0.00`; subsidiary 6 `6,400,000.00`, result `30,041.07`.
- Advance: subsidiary 2, `10,000.00`, paid `2027-06-15`, via `record_zakat_advance`.
- Calculation: all results were `draft`, not `draft_incomplete`. Ahmed (person 1): own funds `30,000,000.00`; non-zakat share `120,062.98`; base `29,879,937.02`; nisab `12,000,000.00`; rate `0.026`; due `776,878.36`; advance share `10,000.00`; remaining before approval `766,878.36`; carry-in/out `0.00`; rule version `2`.
- Approval: `approve_fiscal_year_zakat` succeeded. Ahmed's approved calculation retained due `776,878.36`, advance share `10,000.00`, remaining `766,878.36`; one allocation of `10,000.00` was created. No carryover row was created.
- Carryover: not exercised because this scenario leaves zakat due after the advance. Do not inflate an advance solely to force a surplus unless supported by the existing workflow and approved calculations.
- Comparison status: **blocked before extraction**. Scenario setup and backend service computation/approval were exercised once, but no S13 UI/API payload capture was made before extraction. The paired browser was offline (`paired-offline`), so desktop/mobile UI checks and an actual pre/post request-response comparison cannot be completed. Do not treat this service trace as proof of exact S13 equivalence; no code extraction or code commit was performed.
- Test database disposition: scenario mutations were discarded by a final flush and reload of the unchanged reference fixture after verifying the connected DB was `kds_group_split_test`. No development database was touched.

## Execution guard

Before every reset, verify both `connection.settings_dict["NAME"]` and `SELECT current_database()` equal `kds_group_split_test`. Never modify development DB, fixture, rules, or any company's active state. If a required operation is rejected for an inactive subsidiary, stop and document it.

Test values do not establish business or financial rules. The open owner question—whether inactive subsidiaries belong in zakat completeness—is recorded separately in `SPLIT_PLAN.md`.
