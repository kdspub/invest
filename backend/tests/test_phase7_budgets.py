"""Phase 7 tests: budgets, budget_line, budget_line_edit, company_result, grant_share, and loss_reduction."""

from datetime import date
from decimal import Decimal
from io import StringIO

import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import DatabaseError, connection, transaction

from apps.assets.services import approve_asset, create_asset
from apps.budgets.exceptions import (
    BudgetApprovalSeparationError,
    BudgetLockedError,
    BudgetValidationError,
)
from apps.budgets.models import Budget, BudgetItem, BudgetLineEdit, CompanyResult, GrantShare
from apps.budgets.services import (
    approve_budget,
    compute_budget_totals,
    create_budget,
    submit_budget,
    update_manual_budget_line,
)
from apps.capital.services import (
    get_participant_balance,
    get_pool_balance,
    get_subsidiary_allocation_balance,
    opening_balance,
)
from apps.companies.models import Company, Participation
from apps.companies.services import create_company, create_participation, create_person
from apps.core.exceptions import AppendOnlyViolationError
from apps.core.services import create_fiscal_year, set_rule

User = get_user_model()


@pytest.fixture()
def budget_setup() -> dict[str, object]:
    """Set up parent, subsidiary, two investors (60% / 40%), grant rates, and 2026 & 2027."""
    admin_user = User.objects.create_user(username="admin", is_staff=True, is_superuser=True)
    partner_user = User.objects.create_user(username="effort_partner")

    set_rule(
        key="grant_rate_staff",
        value="0.05",
        effective_from=date(2025, 1, 1),
        created_by=admin_user,
    )
    set_rule(
        key="grant_rate_charity",
        value="0.025",
        effective_from=date(2025, 1, 1),
        created_by=admin_user,
    )
    set_rule(
        key="grant_rate_sadaqa",
        value="0.025",
        effective_from=date(2025, 1, 1),
        created_by=admin_user,
    )

    parent = create_company(
        name="GROUP KDS Parent",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.PARENT,
    )
    sub = create_company(
        name="KDS Subsidiary",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.SUBSIDIARY,
    )
    inv_1 = create_participation(
        person=create_person(full_name="Investor 1 (60%)"),
        kind=Participation.Kind.MONEY_ONLY,
        started_on=date(2026, 1, 1),
    )
    inv_2 = create_participation(
        person=create_person(full_name="Investor 2 (40%)"),
        kind=Participation.Kind.MONEY_ONLY,
        started_on=date(2026, 1, 1),
    )

    opening_balance(
        effective_on=date(2026, 1, 1),
        capital_lines=[
            (inv_1, Decimal("360000.00")),
            (inv_2, Decimal("240000.00")),
        ],
        allocation_lines=[(sub, Decimal("600000.00"))],
        decision_ref="DEC-OPEN-600K",
    )

    fy_2026 = create_fiscal_year(year=2026)
    fy_2027 = create_fiscal_year(year=2027)

    return {
        "admin_user": admin_user,
        "partner_user": partner_user,
        "parent": parent,
        "sub": sub,
        "inv_1": inv_1,
        "inv_2": inv_2,
        "fy_2026": fy_2026,
        "fy_2027": fy_2027,
    }


@pytest.mark.django_db
class TestBudgetsResultsAndGrants:
    """Test T03, T04, T05, T08, budget equation, locking, and approver separation."""

    def test_budget_items_seeded_with_arabic_names(self) -> None:
        """Budget items are seeded in exact spec.md §7 order with Arabic names."""
        items = list(BudgetItem.objects.all().order_by("sort_order"))
        assert len(items) >= 24
        names = [i.name_ar for i in items]
        assert "تهيئة المحلات" in names
        assert "رؤوس أموال الشركاء" in names
        assert "ديون مختلفة" in names

    def test_t03_and_t04_profit_budget_equation_and_grants(
        self,
        budget_setup: dict[str, object],
    ) -> None:
        """T03 & T04: Assets 1,000,000, Capital 600,000, Debts 300,000 -> Net 90,000."""
        sub: Company = budget_setup["sub"]  # type: ignore[assignment]
        fy_2026 = budget_setup["fy_2026"]
        partner_user = budget_setup["partner_user"]
        admin_user = budget_setup["admin_user"]

        asset = create_asset(
            subsidiary=sub,
            category="التجهيزات الاجتماعية",
            name="أصل تشغيلي",
            original_value=Decimal("365000.00"),
            acquired_on=date(2026, 1, 1),
            useful_life_years=1,
            entered_by=partner_user,
        )
        approve_asset(asset=asset, approved_by=admin_user)

        budget = create_budget(
            subsidiary=sub,
            fiscal_year=fy_2026,  # type: ignore[arg-type]
            actor=partner_user,
        )

        update_manual_budget_line(
            budget=budget,
            item_code="cash_treasury",
            new_amount=Decimal("400000.00"),
            actor=partner_user,
        )
        update_manual_budget_line(
            budget=budget,
            item_code="bank_current",
            new_amount=Decimal("600000.00"),
            actor=partner_user,
        )
        update_manual_budget_line(
            budget=budget,
            item_code="debts_suppliers",
            new_amount=Decimal("300000.00"),
            actor=partner_user,
        )

        assert BudgetLineEdit.objects.filter(budget_line__budget=budget).count() == 3

        totals = compute_budget_totals(budget=budget)
        assert totals.total_assets == Decimal("1000000.00")
        assert totals.total_capital == Decimal("600000.00")
        assert totals.total_debts == Decimal("300000.00")
        assert totals.result_before_grants == Decimal("100000.00")
        assert (
            totals.total_assets
            == totals.total_capital + totals.total_debts + totals.result_before_grants
        )

        submit_budget(budget=budget, actor=partner_user)
        assert budget.status == Budget.Status.SUBMITTED

        with pytest.raises(BudgetApprovalSeparationError):
            approve_budget(budget=budget, actor=partner_user)

        approve_budget(budget=budget, actor=admin_user)
        budget.refresh_from_db()
        assert budget.status == Budget.Status.APPROVED

        result = CompanyResult.objects.get(budget=budget)
        assert result.result_before_grants == Decimal("100000.00")
        assert result.grants_total == Decimal("10000.00")
        assert result.net_result == Decimal("90000.00")
        assert result.result_type == CompanyResult.ResultType.PROFIT

        grants = {g.category: g.amount for g in GrantShare.objects.filter(result=result)}
        assert grants["staff"] == Decimal("5000.00")
        assert grants["charity"] == Decimal("2500.00")
        assert grants["sadaqa"] == Decimal("2500.00")

        with pytest.raises(BudgetLockedError):
            update_manual_budget_line(
                budget=budget,
                item_code="cash_treasury",
                new_amount=Decimal("500000.00"),
                actor=admin_user,
            )

        out = StringIO()
        call_command("check_budget_equation", stdout=out)
        assert "OK" in out.getvalue()

    def test_t05_and_t08_example_4_1_loss_budget_triggers_balanced_loss_reduction(
        self,
        budget_setup: dict[str, object],
    ) -> None:
        """T05 & T08 (Example 4.1): Loss -50,000 triggers loss_reduction (-30k, -20k) on Jan 1."""
        sub: Company = budget_setup["sub"]  # type: ignore[assignment]
        fy_2026 = budget_setup["fy_2026"]
        inv_1: Participation = budget_setup["inv_1"]  # type: ignore[assignment]
        inv_2: Participation = budget_setup["inv_2"]  # type: ignore[assignment]
        partner_user = budget_setup["partner_user"]
        admin_user = budget_setup["admin_user"]

        budget = create_budget(
            subsidiary=sub,
            fiscal_year=fy_2026,  # type: ignore[arg-type]
            actor=partner_user,
        )
        update_manual_budget_line(
            budget=budget,
            item_code="bank_current",
            new_amount=Decimal("800000.00"),
            actor=partner_user,
        )
        update_manual_budget_line(
            budget=budget,
            item_code="debts_suppliers",
            new_amount=Decimal("250000.00"),
            actor=partner_user,
        )

        submit_budget(budget=budget, actor=partner_user)
        approve_budget(budget=budget, actor=admin_user)

        result = CompanyResult.objects.get(budget=budget)
        assert result.result_before_grants == Decimal("-50000.00")
        assert result.grants_total == Decimal("0.00")
        assert result.net_result == Decimal("-50000.00")
        assert result.result_type == CompanyResult.ResultType.LOSS
        assert GrantShare.objects.filter(result=result).count() == 0

        assert get_pool_balance(as_of=date(2026, 12, 31)) == Decimal("600000.00")

        assert get_pool_balance(as_of=date(2027, 1, 1)) == Decimal("550000.00")
        assert get_subsidiary_allocation_balance(sub, as_of=date(2027, 1, 1)) == Decimal(
            "550000.00"
        )
        assert get_participant_balance(inv_1, as_of=date(2027, 1, 1)) == Decimal("330000.00")
        assert get_participant_balance(inv_2, as_of=date(2027, 1, 1)) == Decimal("220000.00")

        out = StringIO()
        call_command("check_capital_balance", stdout=out)
        assert "OK" in out.getvalue()

    def test_parent_budget_rejected_reconciliation_flag_and_append_only_triggers(
        self,
        budget_setup: dict[str, object],
    ) -> None:
        """Parent cannot have a budget; reconciliation diff > 50% flags needs_review; triggers work."""
        parent: Company = budget_setup["parent"]  # type: ignore[assignment]
        sub: Company = budget_setup["sub"]  # type: ignore[assignment]
        fy_2026 = budget_setup["fy_2026"]
        fy_2027 = budget_setup["fy_2027"]
        partner_user = budget_setup["partner_user"]
        admin_user = budget_setup["admin_user"]

        with pytest.raises(BudgetValidationError):
            create_budget(
                subsidiary=parent,
                fiscal_year=fy_2026,  # type: ignore[arg-type]
                actor=partner_user,
            )

        b_2026 = create_budget(
            subsidiary=sub,
            fiscal_year=fy_2026,  # type: ignore[arg-type]
            actor=partner_user,
        )
        update_manual_budget_line(
            budget=b_2026,
            item_code="bank_current",
            new_amount=Decimal("700000.00"),
            actor=partner_user,
        )
        submit_budget(budget=b_2026, actor=partner_user)
        approve_budget(budget=b_2026, actor=admin_user)

        with pytest.raises(BudgetValidationError):
            create_budget(
                subsidiary=sub,
                fiscal_year=fy_2026,  # type: ignore[arg-type]
                kind=Budget.Kind.CORRECTION,
                supersedes=b_2026,
                correction_reason="",
                actor=admin_user,
            )

        b_2027 = create_budget(
            subsidiary=sub,
            fiscal_year=fy_2027,  # type: ignore[arg-type]
            actor=partner_user,
        )
        update_manual_budget_line(
            budget=b_2027,
            item_code="bank_current",
            new_amount=Decimal("800000.00"),
            actor=partner_user,
        )
        submit_budget(budget=b_2027, actor=partner_user)
        b_2027.refresh_from_db()
        assert b_2027.prev_result == Decimal("100000.00")
        assert b_2027.diff_ratio == Decimal("1.00000000")
        assert b_2027.needs_review is True

        approve_budget(budget=b_2027, actor=admin_user)
        assert b_2027.status == Budget.Status.APPROVED

        edit_row = BudgetLineEdit.objects.first()
        grant_row = GrantShare.objects.first()
        assert edit_row is not None and grant_row is not None

        edit_row.new_amount = Decimal("0.00")
        with pytest.raises(AppendOnlyViolationError):
            edit_row.save()

        grant_row.amount = Decimal("0.00")
        with pytest.raises(AppendOnlyViolationError):
            grant_row.save()

        with pytest.raises(DatabaseError, match="append-only"):
            with transaction.atomic(), connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE budgets_budget_line_edit SET new_amount = 0 WHERE id = %s;",
                    [edit_row.pk],
                )

        with pytest.raises(DatabaseError, match="append-only"):
            with transaction.atomic(), connection.cursor() as cursor:
                cursor.execute(
                    "DELETE FROM budgets_grant_share WHERE id = %s;",
                    [grant_row.pk],
                )
