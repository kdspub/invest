"""Phase 8 tests: distribution, distribution_line, entitlement, choice, payment, and deadlines."""

from datetime import date, datetime
from decimal import Decimal
from io import StringIO

import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import DatabaseError, connection, transaction
from django.utils import timezone

from apps.budgets.models import CompanyResult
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
    get_pool_weights_for_year,
    get_subsidiary_allocation_balance,
    opening_balance,
)
from apps.companies.models import Company, Participation
from apps.companies.services import (
    create_company,
    create_participation,
    create_person,
    rebalance_effort_assignments,
    set_company_split,
)
from apps.core.exceptions import AppendOnlyViolationError
from apps.core.services import create_fiscal_year, set_rule
from apps.distributions.exceptions import EntitlementLimitViolationError
from apps.distributions.models import (
    Distribution,
    DistributionLine,
    Entitlement,
)
from apps.distributions.services import (
    approve_distribution,
    compute_withdraw_deadline_for_entitlement,
    get_entitlement_remaining_balance,
    prepare_distribution,
    process_withdraw_deadlines,
    record_entitlement_choice,
    record_payment,
    reverse_payment,
    review_distribution,
)

User = get_user_model()


@pytest.fixture()
def dist_setup() -> dict[str, object]:
    """Set up parent, subsidiaries, effort partners A/B/C, investors X/Y, and 2026 & 2027."""
    admin_user = User.objects.create_user(username="admin_dist", is_staff=True, is_superuser=True)
    partner_user = User.objects.create_user(username="partner_dist")

    for k in ("grant_rate_staff", "grant_rate_charity", "grant_rate_sadaqa"):
        set_rule(
            key=k,
            value="0.00",
            effective_from=date(2025, 1, 1),
            created_by=admin_user,
        )

    parent = create_company(
        name="GROUP KDS Parent",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.PARENT,
    )
    sub_ex31 = create_company(
        name="Sub Example 3.1",
        founded_on=date(2026, 1, 1),
        company_type=Company.CompanyType.SUBSIDIARY,
    )
    sub_mid = create_company(
        name="Sub Mid-Year Example 3.2",
        founded_on=date(2026, 4, 1),
        company_type=Company.CompanyType.SUBSIDIARY,
    )

    p_a = create_participation(
        person=create_person(full_name="Partner A"),
        kind=Participation.Kind.EFFORT_ONLY,
        started_on=date(2026, 1, 1),
    )
    p_b = create_participation(
        person=create_person(full_name="Partner B"),
        kind=Participation.Kind.EFFORT_ONLY,
        started_on=date(2026, 1, 1),
    )
    p_c = create_participation(
        person=create_person(full_name="Partner C"),
        kind=Participation.Kind.EFFORT_ONLY,
        started_on=date(2026, 4, 11),
    )
    inv_x = create_participation(
        person=create_person(full_name="Investor X (70%)"),
        kind=Participation.Kind.MONEY_ONLY,
        started_on=date(2026, 1, 1),
    )
    inv_y = create_participation(
        person=create_person(full_name="Investor Y (30%)"),
        kind=Participation.Kind.MONEY_ONLY,
        started_on=date(2026, 1, 1),
    )

    opening_balance(
        effective_on=date(2026, 1, 1),
        capital_lines=[
            (inv_x, Decimal("700000.00")),
            (inv_y, Decimal("300000.00")),
        ],
        allocation_lines=[(sub_ex31, Decimal("1000000.00"))],
        decision_ref="DEC-OPEN-1M",
    )

    fy_2026 = create_fiscal_year(year=2026)
    fy_2027 = create_fiscal_year(year=2027)

    return {
        "admin_user": admin_user,
        "partner_user": partner_user,
        "parent": parent,
        "sub_ex31": sub_ex31,
        "sub_mid": sub_mid,
        "p_a": p_a,
        "p_b": p_b,
        "p_c": p_c,
        "inv_x": inv_x,
        "inv_y": inv_y,
        "fy_2026": fy_2026,
        "fy_2027": fy_2027,
    }


def _create_approved_result(
    *,
    subsidiary: Company,
    fiscal_year: object,
    target_net_result: Decimal,
    partner_user: object,
    admin_user: object,
) -> CompanyResult:
    """Helper to create and approve a budget yielding `target_net_result` (with 0 grants)."""
    budget = create_budget(
        subsidiary=subsidiary,
        fiscal_year=fiscal_year,  # type: ignore[arg-type]
        actor=partner_user,
    )
    allocated = get_subsidiary_allocation_balance(
        subsidiary,
        as_of=fiscal_year.end_date,  # type: ignore[attr-defined]
    )
    if target_net_result >= Decimal("0.00"):
        update_manual_budget_line(
            budget=budget,
            item_code="bank_current",
            new_amount=allocated + target_net_result,
            actor=partner_user,
        )
    else:
        update_manual_budget_line(
            budget=budget,
            item_code="bank_current",
            new_amount=allocated,
            actor=partner_user,
        )
        update_manual_budget_line(
            budget=budget,
            item_code="debts_suppliers",
            new_amount=abs(target_net_result),
            actor=partner_user,
        )
    submit_budget(budget=budget, actor=partner_user)
    approve_budget(budget=budget, actor=admin_user)
    return CompanyResult.objects.get(budget=budget)


@pytest.mark.django_db
class TestDistributionsEntitlementsAndPayments:
    """Test T06, T07, T07b, T01b, T01c, idempotency, payment limits, and derived misc debts."""

    def test_t06_and_t07_example_3_1_and_idempotency(
        self,
        dist_setup: dict[str, object],
    ) -> None:
        """T06 & T07 (Example 3.1): Net 365,000 distributed accurately with idempotency."""
        sub: Company = dist_setup["sub_ex31"]  # type: ignore[assignment]
        p_a: Participation = dist_setup["p_a"]  # type: ignore[assignment]
        p_b: Participation = dist_setup["p_b"]  # type: ignore[assignment]
        p_c: Participation = dist_setup["p_c"]  # type: ignore[assignment]
        inv_x: Participation = dist_setup["inv_x"]  # type: ignore[assignment]
        inv_y: Participation = dist_setup["inv_y"]  # type: ignore[assignment]
        fy_2026 = dist_setup["fy_2026"]
        partner_user = dist_setup["partner_user"]
        admin_user = dist_setup["admin_user"]

        set_company_split(
            subsidiary=sub,
            effort_share=Decimal("0.65"),
            money_share=Decimal("0.35"),
            effective_from=date(2026, 1, 1),
            decision_ref="DEC-S1",
        )
        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=date(2026, 1, 1),
            assignments=[(p_a, Decimal("0.50")), (p_b, Decimal("0.50"))],
            decision_ref="DEC-E1",
        )
        day_101 = date(2026, 4, 11)
        set_company_split(
            subsidiary=sub,
            effort_share=Decimal("0.50"),
            money_share=Decimal("0.50"),
            effective_from=day_101,
            decision_ref="DEC-S2",
        )
        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=day_101,
            assignments=[
                (p_a, Decimal("0.40")),
                (p_b, Decimal("0.30")),
                (p_c, Decimal("0.30")),
            ],
            decision_ref="DEC-E2",
        )

        comp_res = _create_approved_result(
            subsidiary=sub,
            fiscal_year=fy_2026,
            target_net_result=Decimal("365000.00"),
            partner_user=partner_user,
            admin_user=admin_user,
        )

        dist = prepare_distribution(
            company_result=comp_res,
            idempotency_key="DIST-2026-EX31",
            actor=admin_user,
        )
        assert dist.status == Distribution.Status.DRAFT

        dist_dup = prepare_distribution(
            company_result=comp_res,
            idempotency_key="DIST-2026-EX31",
            actor=admin_user,
        )
        assert dist_dup.pk == dist.pk

        review_distribution(distribution=dist, actor=admin_user)
        assert dist.status == Distribution.Status.REVIEWED

        approve_distribution(distribution=dist, actor=admin_user)
        assert dist.status == Distribution.Status.APPROVED

        approve_distribution(distribution=dist, actor=admin_user)
        assert Entitlement.objects.filter(distribution_line__distribution=dist).count() == 5

        lines = {
            (line.participation_id, line.component): line.share_amount
            for line in dist.lines.all()
        }
        assert lines[(p_a.pk, DistributionLine.Component.EFFORT)] == Decimal("85500.00")
        assert lines[(p_b.pk, DistributionLine.Component.EFFORT)] == Decimal("72250.00")
        assert lines[(p_c.pk, DistributionLine.Component.EFFORT)] == Decimal("39750.00")
        assert lines[(inv_x.pk, DistributionLine.Component.MONEY)] == Decimal("117250.00")
        assert lines[(inv_y.pk, DistributionLine.Component.MONEY)] == Decimal("50250.00")
        assert sum(lines.values()) == Decimal("365000.00")

        out = StringIO()
        call_command("check_distribution_sum", stdout=out)
        assert "OK" in out.getvalue()

    def test_t07b_example_3_2_mid_year_subsidiary_distribution(
        self,
        dist_setup: dict[str, object],
    ) -> None:
        """T07b (Example 3.2): Subsidiary first allocated Apr 1, 2026 -> 275 active days."""
        sub_mid: Company = dist_setup["sub_mid"]  # type: ignore[assignment]
        p_a: Participation = dist_setup["p_a"]  # type: ignore[assignment]
        inv_x: Participation = dist_setup["inv_x"]  # type: ignore[assignment]
        inv_y: Participation = dist_setup["inv_y"]  # type: ignore[assignment]
        fy_2026 = dist_setup["fy_2026"]
        partner_user = dist_setup["partner_user"]
        admin_user = dist_setup["admin_user"]

        add_capital(
            participation=inv_x,
            amount=Decimal("70000.00"),
            effective_on=date(2026, 4, 1),
            allocations=[(sub_mid, Decimal("70000.00"))],
            decision_ref="DEC-MID-X",
        )
        add_capital(
            participation=inv_y,
            amount=Decimal("30000.00"),
            effective_on=date(2026, 4, 1),
            allocations=[(sub_mid, Decimal("30000.00"))],
            decision_ref="DEC-MID-Y",
        )

        set_company_split(
            subsidiary=sub_mid,
            effort_share=Decimal("0.50"),
            money_share=Decimal("0.50"),
            effective_from=date(2026, 4, 1),
            decision_ref="DEC-MID-SPLIT",
        )
        rebalance_effort_assignments(
            subsidiary=sub_mid,
            effective_from=date(2026, 4, 1),
            assignments=[(p_a, Decimal("1.00"))],
            decision_ref="DEC-MID-EFF",
        )

        comp_res = _create_approved_result(
            subsidiary=sub_mid,
            fiscal_year=fy_2026,
            target_net_result=Decimal("275000.00"),
            partner_user=partner_user,
            admin_user=admin_user,
        )

        dist = prepare_distribution(
            company_result=comp_res,
            idempotency_key="DIST-2026-MID",
            actor=admin_user,
        )
        review_distribution(distribution=dist, actor=admin_user)
        approve_distribution(distribution=dist, actor=admin_user)

        assert dist.calc_details["active_days"] == 275
        lines = {
            (line.participation_id, line.component): line.share_amount
            for line in dist.lines.all()
        }
        assert lines[(p_a.pk, DistributionLine.Component.EFFORT)] == Decimal("137500.00")
        assert lines[(inv_x.pk, DistributionLine.Component.MONEY)] == Decimal("96250.00")
        assert lines[(inv_y.pk, DistributionLine.Component.MONEY)] == Decimal("41250.00")
        assert sum(lines.values()) == Decimal("275000.00")

    def test_t01b_t01c_payments_choices_deadlines_and_derived_misc_debts(
        self,
        dist_setup: dict[str, object],
    ) -> None:
        """T01b & T01c (Examples 1.4 & 1.5): Choices, payments, and auto-reinvest on deadline."""
        sub: Company = dist_setup["sub_ex31"]  # type: ignore[assignment]
        p_a: Participation = dist_setup["p_a"]  # type: ignore[assignment]
        inv_x: Participation = dist_setup["inv_x"]  # type: ignore[assignment]
        inv_y: Participation = dist_setup["inv_y"]  # type: ignore[assignment]
        fy_2026 = dist_setup["fy_2026"]
        fy_2027 = dist_setup["fy_2027"]
        partner_user = dist_setup["partner_user"]
        admin_user = dist_setup["admin_user"]

        set_company_split(
            subsidiary=sub,
            effort_share=Decimal("0.50"),
            money_share=Decimal("0.50"),
            effective_from=date(2026, 1, 1),
            decision_ref="DEC-S",
        )
        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=date(2026, 1, 1),
            assignments=[(p_a, Decimal("1.00"))],
            decision_ref="DEC-E",
        )

        comp_res = _create_approved_result(
            subsidiary=sub,
            fiscal_year=fy_2026,
            target_net_result=Decimal("100000.00"),
            partner_user=partner_user,
            admin_user=admin_user,
        )

        approved_early = timezone.make_aware(datetime(2027, 3, 1, 12, 0, 0))
        dist = prepare_distribution(
            company_result=comp_res,
            idempotency_key="DIST-DEADLINE-TEST",
            actor=admin_user,
        )
        review_distribution(distribution=dist, actor=admin_user)
        approve_distribution(
            distribution=dist,
            actor=admin_user,
            approved_at=approved_early,
        )

        ent_x = Entitlement.objects.get(
            distribution_line__distribution=dist,
            participation=inv_x,
        )
        assert ent_x.amount == Decimal("35000.00")
        assert compute_withdraw_deadline_for_entitlement(ent_x) == date(2027, 8, 1)

        # T01c (Example 1.5): Approved Aug 20, 2027 -> deadline Aug 20 + 30 days = Sep 19, 2027
        late_approved = timezone.make_aware(datetime(2027, 8, 20, 10, 0, 0))
        assert compute_withdraw_deadline_for_entitlement(
            ent_x, approved_at_override=late_approved
        ) == date(2027, 9, 19)

        # X chooses to reinvest 15,000 and withdraw 20,000
        record_entitlement_choice(
            entitlement=ent_x,
            withdraw_amount=Decimal("20000.00"),
            reinvest_amount=Decimal("15000.00"),
            decided_by=admin_user,
        )
        assert get_participant_balance(inv_x, as_of=date(2027, 1, 1)) == Decimal("715000.00")
        assert get_entitlement_remaining_balance(ent_x) == Decimal("20000.00")

        # Partial payment of 10,000 -> remaining unpaid = 10,000.00
        pay1 = record_payment(
            entitlement=ent_x,
            amount=Decimal("10000.00"),
            paid_on=date(2027, 4, 1),
            method="bank_transfer",
            created_by=admin_user,
        )
        assert get_entitlement_remaining_balance(ent_x) == Decimal("10000.00")

        # Over-payment (15,000 > remaining 10,000) is rejected
        with pytest.raises(EntitlementLimitViolationError):
            record_payment(
                entitlement=ent_x,
                amount=Decimal("15000.00"),
                paid_on=date(2027, 4, 2),
                method="cash",
                created_by=admin_user,
            )

        # Pay Partner A (50,000) and Investor Y (15,000) so only X's 10,000 remains unpaid
        ent_a = Entitlement.objects.get(
            distribution_line__distribution=dist,
            participation=p_a,
        )
        record_payment(
            entitlement=ent_a,
            amount=Decimal("50000.00"),
            paid_on=date(2027, 4, 1),
            method="bank_transfer",
            created_by=admin_user,
        )
        ent_y = Entitlement.objects.get(
            distribution_line__distribution=dist,
            participation=inv_y,
        )
        record_payment(
            entitlement=ent_y,
            amount=Decimal("15000.00"),
            paid_on=date(2027, 4, 1),
            method="bank_transfer",
            created_by=admin_user,
        )

        # Before Aug 1, 2027, opening 2027 budget shows 10,000 in derived 'debts_misc_derived'
        b_2027 = create_budget(
            subsidiary=sub,
            fiscal_year=fy_2027,  # type: ignore[arg-type]
            actor=partner_user,
        )
        totals_before = compute_budget_totals(budget=b_2027)
        assert totals_before.total_debts == Decimal("10000.00")

        # T01b (Example 1.4): On Aug 1, 2027, auto-reinvest the remaining 10,000
        processed = process_withdraw_deadlines(as_of=date(2027, 8, 1))
        assert len(processed) == 1
        assert get_entitlement_remaining_balance(ent_x) == Decimal("0.00")

        # Investor X capital on Jan 1, 2027: 700,000 + 15,000 + 10,000 = 725,000.00 (365 days)
        assert get_participant_balance(inv_x, as_of=date(2027, 1, 1)) == Decimal("725000.00")
        weights_2027 = get_pool_weights_for_year(
            year_start=date(2027, 1, 1),
            year_end=date(2027, 12, 31),
        )
        assert weights_2027.weighted_amounts[inv_x.pk] == Decimal("725000.00") * Decimal("365")

        processed_again = process_withdraw_deadlines(as_of=date(2027, 8, 2))
        assert len(processed_again) == 0

        totals_after = compute_budget_totals(budget=b_2027)
        assert totals_after.total_debts == Decimal("0.00")

        rev = reverse_payment(
            payment=pay1,
            paid_on=date(2027, 5, 1),
            reason="تصحيح خطأ إدخال دفعة",
            created_by=admin_user,
        )
        assert rev.amount == Decimal("-10000.00")
        assert rev.reverses_id == pay1.pk

        pay1.amount = Decimal("0.00")
        with pytest.raises(AppendOnlyViolationError):
            pay1.save()

        with pytest.raises(DatabaseError, match="append-only"):
            with transaction.atomic(), connection.cursor() as cursor:
                cursor.execute(
                    "DELETE FROM distributions_payment WHERE id = %s;",
                    [pay1.pk],
                )

        out = StringIO()
        call_command("check_entitlement_limits", stdout=out)
        assert "OK" in out.getvalue()

    def test_loss_distribution_creates_loss_lines_and_no_entitlements(
        self,
        dist_setup: dict[str, object],
    ) -> None:
        """For a loss result, distribution creates component='loss' lines and 0 entitlements."""
        sub: Company = dist_setup["sub_ex31"]  # type: ignore[assignment]
        p_a: Participation = dist_setup["p_a"]  # type: ignore[assignment]
        inv_x: Participation = dist_setup["inv_x"]  # type: ignore[assignment]
        inv_y: Participation = dist_setup["inv_y"]  # type: ignore[assignment]
        fy_2026 = dist_setup["fy_2026"]
        partner_user = dist_setup["partner_user"]
        admin_user = dist_setup["admin_user"]

        set_company_split(
            subsidiary=sub,
            effort_share=Decimal("0.50"),
            money_share=Decimal("0.50"),
            effective_from=date(2026, 1, 1),
            decision_ref="DEC-LOSS-S",
        )
        rebalance_effort_assignments(
            subsidiary=sub,
            effective_from=date(2026, 1, 1),
            assignments=[(p_a, Decimal("1.00"))],
            decision_ref="DEC-LOSS-E",
        )

        comp_res = _create_approved_result(
            subsidiary=sub,
            fiscal_year=fy_2026,
            target_net_result=Decimal("-50000.00"),
            partner_user=partner_user,
            admin_user=admin_user,
        )

        dist = prepare_distribution(
            company_result=comp_res,
            idempotency_key="DIST-LOSS-2026",
            actor=admin_user,
        )
        review_distribution(distribution=dist, actor=admin_user)
        approve_distribution(distribution=dist, actor=admin_user)

        lines = list(dist.lines.all())
        assert len(lines) == 2
        assert all(line.component == DistributionLine.Component.LOSS for line in lines)
        by_part = {line.participation_id: line.share_amount for line in lines}
        assert by_part[inv_x.pk] == Decimal("-35000.00")
        assert by_part[inv_y.pk] == Decimal("-15000.00")
        assert sum(by_part.values()) == Decimal("-50000.00")
        assert Entitlement.objects.filter(distribution_line__distribution=dist).count() == 0
