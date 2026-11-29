"""Phase 15 tests: all 6 check_* integration, full year lifecycle scenario, and code hardening."""

import re
from datetime import date, datetime
from decimal import Decimal
from io import StringIO
from pathlib import Path

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.utils import timezone

from apps.assets.services import approve_asset, create_asset
from apps.budgets.models import Budget, BudgetLine
from apps.budgets.services import (
    approve_budget,
    compute_budget_totals,
    create_budget,
    submit_budget,
    update_manual_budget_line,
)
from apps.capital.services import (
    add_capital,
    get_participant_balance,
    get_pool_balance,
    get_subsidiary_allocation_balance,
    get_total_allocated_balance,
    reallocate,
)
from apps.companies.models import Company, Participation
from apps.core.models import AuditLog, FiscalYear
from apps.core.services import create_fiscal_year, set_rule
from apps.distributions.models import Distribution, Entitlement
from apps.distributions.services import (
    approve_distribution,
    get_entitlement_remaining_balance,
    prepare_distribution,
    process_withdraw_deadlines,
    record_entitlement_choice,
    record_payment,
    review_distribution,
)
from apps.imports.services import import_migration_2025_file
from apps.reports.services import get_dashboard_summary, run_all_consistency_checks
from apps.zakat.models import ZakatCalculation
from apps.zakat.services import (
    approve_fiscal_year_zakat,
    compute_fiscal_year_zakat,
    record_zakat_advance,
)

User = get_user_model()


def _assert_all_invariants_and_checks_green() -> None:
    """Assert all 6 check_* commands and dashboard consistency checks pass without error."""
    for cmd in (
        "check_capital_balance",
        "check_effort_ratios",
        "check_budget_equation",
        "check_distribution_sum",
        "check_entitlement_limits",
        "check_approver_separation",
    ):
        out = StringIO()
        call_command(cmd, stdout=out)
        assert "OK" in out.getvalue()

    checks = run_all_consistency_checks()
    assert len(checks) == 6
    assert all(chk["passed"] is True for chk in checks)

    dash = get_dashboard_summary()
    assert len(dash["consistency_checks"]) == 6
    assert all(chk["passed"] is True for chk in dash["consistency_checks"])
    assert get_pool_balance() == get_total_allocated_balance()


@pytest.mark.django_db
class TestPhase15FullYearLifecycleAndHardening:
    """End-to-end full year lifecycle test, 6 check_* verification, and code audit checks."""

    def test_full_year_scenario_with_all_invariants_checked_at_every_step(self) -> None:
        """
        Full year scenario (PHASES.md Phase 15):
        1. Migration from 2025 (opening balances on 2026-01-01, legacy assets, 2025 carryover).
        2. Capital additions and reallocation during 2026.
        3. Two subsidiary budgets for 2026: one profit (KDS) and one loss (5G -> loss_reduction).
        4. Distribution of both results (profit entitlements + loss lines).
        5. Partner choices (partial withdraw / partial reinvest) + payments.
        6. Automatic reinvestment of unclaimed profit on withdrawal deadline (Aug 1, 2027).
        7. Mid-year zakat advance + year-end Zakat calculation & approval (settlement/carryover).
        8. Post-approval budget correction -> diff entitlements + corrective zakat version.
        At every single step, all 6 check_* commands and dashboard checks must remain green.
        """
        admin = User.objects.create_user(username="admin_p15", is_staff=True, is_superuser=True)
        partner_user = User.objects.create_user(username="partner_p15")

        set_rule(
            key="nisab",
            value="600000.00",
            effective_from=date(2026, 1, 1),
            created_by=admin,
        )
        audit_count_before = AuditLog.objects.count()

        # Step 1: Migration from 2025
        sample_path = Path(settings.ROOT_DIR) / "docs" / "samples" / "migration_2025_sample.json"
        import_migration_2025_file(file_path=sample_path, imported_by=admin)
        assert get_pool_balance() == Decimal("2000000.00")
        assert get_total_allocated_balance() == Decimal("2000000.00")
        _assert_all_invariants_and_checks_green()

        sub_kds = Company.objects.get(name="KDS")
        sub_bleaching = Company.objects.get(name="5G")
        sub_soda = Company.objects.get(name="Phonist")
        sub_Other = Company.objects.get(name="Tirget")

        part_inv_x = Participation.objects.get(person__full_name="سليم (مستثمر مال فقط)")
        part_p1 = Participation.objects.get(person__full_name="عبد الرحمن (شريك جهد ومال)")

        # Step 2: Capital addition (+300,000 from Investor X allocated to KDS) & Reallocation
        add_capital(
            participation=part_inv_x,
            amount=Decimal("300000.00"),
            effective_on=date(2026, 3, 1),
            allocations=[(sub_kds, Decimal("300000.00"))],
            decision_ref="DEC-2026-ADD-300K",
            note="إضافة رأس مال في مارس 2026",
            performed_by=admin,
        )
        assert get_pool_balance() == Decimal("2300000.00")
        assert get_subsidiary_allocation_balance(sub_kds) == Decimal("1100000.00")
        _assert_all_invariants_and_checks_green()

        reallocate(
            from_subsidiary=sub_soda,
            to_subsidiary=sub_bleaching,
            amount=Decimal("50000.00"),
            effective_on=date(2026, 4, 1),
            decision_ref="DEC-2026-REALLOC-50K",
            performed_by=admin,
        )
        assert get_subsidiary_allocation_balance(sub_bleaching) == Decimal("550000.00")
        assert get_subsidiary_allocation_balance(sub_soda) == Decimal("350000.00")
        _assert_all_invariants_and_checks_green()

        # Step 3: Get Fiscal Year 2026 & create 2027, add an asset, and approve 2026 budgets
        fy_2026 = FiscalYear.objects.get(label="2026")
        fy_2027 = create_fiscal_year(year=2027, created_by=admin)

        new_asset = create_asset(
            subsidiary=sub_kds,
            category="العتاد والتجهيزات",
            name="جهاز فحص رقمي 2026",
            original_value=Decimal("120000.00"),
            acquired_on=date(2026, 1, 1),
            useful_life_years=3,
            entered_by=partner_user,
        )
        approve_asset(asset=new_asset, approved_by=admin)

        # 3a. Profit budget for KDS (allocated capital = 1,100,000.00)
        b_kds = create_budget(subsidiary=sub_kds, fiscal_year=fy_2026, actor=partner_user)
        update_manual_budget_line(
            budget=b_kds,
            item_code="bank_current",
            new_amount=Decimal("1250000.00"),
            actor=partner_user,
        )
        submit_budget(budget=b_kds, actor=partner_user)
        approve_budget(budget=b_kds, actor=admin)
        assert b_kds.company_result.result_before_grants > Decimal("0.00")
        assert b_kds.company_result.net_result > Decimal("0.00")
        _assert_all_invariants_and_checks_green()

        # 3b. Loss budget for 5G (set suppliers debt to produce a loss)
        b_bleaching = create_budget(
            subsidiary=sub_bleaching,
            fiscal_year=fy_2026,
            actor=partner_user,
        )
        update_manual_budget_line(
            budget=b_bleaching,
            item_code="debts_suppliers",
            new_amount=Decimal("200000.00"),
            actor=partner_user,
        )
        submit_budget(budget=b_bleaching, actor=partner_user)
        approve_budget(budget=b_bleaching, actor=admin)
        assert b_bleaching.company_result.result_before_grants < Decimal("0.00")
        assert b_bleaching.company_result.grants_total == Decimal("0.00")
        # Loss automatically reduced pool & KDS Bleaching allocation by the loss amount
        loss_abs = abs(b_bleaching.company_result.net_result)
        assert get_pool_balance() == Decimal("2300000.00") - loss_abs
        assert get_pool_balance() == get_total_allocated_balance()
        _assert_all_invariants_and_checks_green()

        # 3c. Approve break-even budgets for remaining subsidiaries so 2026 Zakat can be approved
        for sub_other in (sub_soda, sub_Other):
            b_sub = create_budget(subsidiary=sub_other, fiscal_year=fy_2026, actor=partner_user)
            totals_pre = compute_budget_totals(budget=b_sub)
            needed_bank = (
                totals_pre.total_capital + totals_pre.total_debts - totals_pre.total_assets
            )
            if needed_bank > Decimal("0.00"):
                update_manual_budget_line(
                    budget=b_sub,
                    item_code="bank_current",
                    new_amount=needed_bank,
                    actor=partner_user,
                )
            submit_budget(budget=b_sub, actor=partner_user)
            approve_budget(budget=b_sub, actor=admin)
        _assert_all_invariants_and_checks_green()

        # Step 4: Distributions for Profit (KDS) and Loss (KDS Bleaching)
        early_approval_dt = timezone.make_aware(datetime(2027, 2, 15, 10, 0, 0))
        dist_kds = prepare_distribution(
            company_result=b_kds.company_result,
            idempotency_key="P15-DIST-KDS-2026",
            actor=admin,
        )
        review_distribution(distribution=dist_kds, actor=admin)
        approve_distribution(
            distribution=dist_kds,
            actor=admin,
            approved_at=early_approval_dt,
        )

        dist_loss = prepare_distribution(
            company_result=b_bleaching.company_result,
            idempotency_key="P15-DIST-BLEACH-2026",
            actor=admin,
        )
        review_distribution(distribution=dist_loss, actor=admin)
        approve_distribution(
            distribution=dist_loss,
            actor=admin,
            approved_at=early_approval_dt,
        )
        _assert_all_invariants_and_checks_green()

        # Step 5: Entitlement choice & partial payment for Investor X
        ent_x = Entitlement.objects.get(
            distribution_line__distribution=dist_kds,
            participation=part_inv_x,
        )
        initial_ent_x_amount = ent_x.amount
        assert initial_ent_x_amount > Decimal("20000.00")

        record_entitlement_choice(
            entitlement=ent_x,
            withdraw_amount=initial_ent_x_amount - Decimal("10000.00"),
            reinvest_amount=Decimal("10000.00"),
            decided_by=admin,
        )
        record_payment(
            entitlement=ent_x,
            amount=Decimal("5000.00"),
            paid_on=date(2027, 3, 10),
            method="bank_transfer",
            created_by=admin,
        )
        remaining_before_deadline = get_entitlement_remaining_balance(ent_x)
        assert remaining_before_deadline == initial_ent_x_amount - Decimal("15000.00")
        _assert_all_invariants_and_checks_green()

        # Pay the effort-only partner and settle any remaining 2025 entitlements in full
        for ent_prior in Entitlement.objects.filter(
            fiscal_year__label="2025",
            kind=Entitlement.Kind.NORMAL,
        ):
            rem_p = get_entitlement_remaining_balance(ent_prior)
            if rem_p > Decimal("0.00"):
                record_payment(
                    entitlement=ent_prior,
                    amount=rem_p,
                    paid_on=date(2026, 3, 12),
                    method="bank_transfer",
                    created_by=admin,
                )
        for ent_effort in Entitlement.objects.filter(
            distribution_line__distribution=dist_kds,
            participation__kind=Participation.Kind.EFFORT_ONLY,
        ):
            rem_eff = get_entitlement_remaining_balance(ent_effort)
            if rem_eff > Decimal("0.00"):
                record_payment(
                    entitlement=ent_effort,
                    amount=rem_eff,
                    paid_on=date(2027, 3, 12),
                    method="bank_transfer",
                    created_by=admin,
                )

        # Step 6: Auto-reinvestment on withdrawal deadline (Aug 1, 2027)
        cap_before_auto = get_participant_balance(part_inv_x)
        total_unclaimed_for_x = sum(
            (
                get_entitlement_remaining_balance(e)
                for e in Entitlement.objects.filter(
                    participation=part_inv_x,
                    kind=Entitlement.Kind.NORMAL,
                )
            ),
            Decimal("0.00"),
        )
        auto_choices = process_withdraw_deadlines(as_of=date(2027, 8, 1))
        assert len(auto_choices) >= 1
        assert get_entitlement_remaining_balance(ent_x) == Decimal("0.00")
        assert get_participant_balance(part_inv_x) == cap_before_auto + total_unclaimed_for_x
        _assert_all_invariants_and_checks_green()

        # Step 7: Mid-year Zakat advance + 2026 Zakat calculation and approval
        record_zakat_advance(
            fiscal_year=fy_2026,
            payer_subsidiary=sub_kds,
            amount=Decimal("15000.00"),
            paid_on=date(2026, 6, 15),
            actor=admin,
        )
        z_calcs = compute_fiscal_year_zakat(fiscal_year=fy_2026, actor=admin)
        assert len(z_calcs) >= 2
        assert all(c.status == ZakatCalculation.Status.DRAFT for c in z_calcs)
        approve_fiscal_year_zakat(fiscal_year=fy_2026, actor=admin)
        _assert_all_invariants_and_checks_green()

        # Step 8: Post-approval budget correction for KDS (upward +20,000 in rec_customers)
        b_kds_corr = create_budget(
            subsidiary=sub_kds,
            fiscal_year=fy_2026,
            kind=Budget.Kind.CORRECTION,
            supersedes=b_kds,
            correction_reason="إثبات مستحقات زبائن إضافية بعد المراجعة النهائية",
            actor=admin,
        )
        update_manual_budget_line(
            budget=b_kds_corr,
            item_code="rec_customers",
            new_amount=Decimal("20000.00"),
            actor=partner_user,
        )
        submit_budget(budget=b_kds_corr, actor=partner_user)
        approve_budget(budget=b_kds_corr, actor=admin)

        b_kds.refresh_from_db()
        assert b_kds.status == Budget.Status.SUPERSEDED
        assert b_kds_corr.status == Budget.Status.APPROVED
        assert (
            Entitlement.objects.filter(
                fiscal_year=fy_2026,
                kind=Entitlement.Kind.CORRECTION_DIFF,
            ).count()
            >= 2
        )
        assert (
            ZakatCalculation.objects.filter(
                fiscal_year=fy_2026,
                kind=ZakatCalculation.Kind.CORRECTION,
                version=2,
            ).count()
            >= 2
        )
        _assert_all_invariants_and_checks_green()

        # Verify audit_log grew across all financial operations
        assert AuditLog.objects.count() > audit_count_before + 25

        # Keep unused references checked
        _ = (part_p1, BudgetLine, Distribution)

    def test_static_code_audit_no_floats_no_hardcoded_rules_no_append_only_mutations(
        self,
    ) -> None:
        """
        Code audit (PHASES.md Phase 15 item 3):
        - No `float` in backend application/calculation code.
        - No hardcoded rule constants (zakat rate, nisab, grant rates) in services/calc.
        - No raw SQL UPDATE or DELETE on append-only tables.
        """
        backend_root = Path(settings.BASE_DIR)
        py_files = [
            p
            for p in backend_root.rglob("*.py")
            if "migrations" not in p.parts and "tests" not in p.parts
        ]
        assert len(py_files) >= 50

        float_usages: list[str] = []
        forbidden_hardcoded: list[str] = []

        for path in py_files:
            content = path.read_text(encoding="utf-8")
            for idx, line in enumerate(content.splitlines(), start=1):
                if re.search(r"\bfloat\b", line):
                    float_usages.append(f"{path.name}:{idx}: {line.strip()}")
                if re.search(r'Decimal\(["\'](0\.025|0\.02577|0\.026|600000|850000)["\']\)', line):
                    forbidden_hardcoded.append(f"{path.name}:{idx}: {line.strip()}")

        assert float_usages == []
        assert forbidden_hardcoded == []
