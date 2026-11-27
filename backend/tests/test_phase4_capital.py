"""Phase 4 tests: capital operations, movements, allocations, and balance invariant (T16, T17)."""

from datetime import date, datetime
from decimal import Decimal
from io import StringIO

import pytest
from django.core.management import call_command
from django.db import DatabaseError, connection, transaction
from django.utils import timezone

from apps.capital.exceptions import CapitalBalanceViolationError, CapitalValidationError
from apps.capital.models import AllocationMovement, CapitalMovement, CapitalOperation
from apps.capital.services import (
    add_capital,
    allocate_capital,
    get_participant_allocated_balance,
    get_participant_balance,
    get_participant_subsidiary_balance,
    get_participant_unallocated_balance,
    get_pool_balance,
    get_pool_weights_for_year,
    get_subsidiary_allocation_balance,
    get_total_allocated_balance,
    get_total_unallocated_balance,
    opening_balance,
    reallocate,
    record_loss_reduction,
    record_profit_reinvest,
    withdraw_capital,
)
from apps.companies.models import Company, Participation
from apps.companies.services import create_company, create_participation, create_person
from apps.core.exceptions import AppendOnlyViolationError


@pytest.fixture()
def group_setup() -> dict[str, object]:
    """Create parent company, two subsidiaries (A and B), and two investors (X and Y)."""
    parent = create_company(
        name="GROUP KDS Parent",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.PARENT,
    )
    sub_a = create_company(
        name="Subsidiary A",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.SUBSIDIARY,
    )
    sub_b = create_company(
        name="Subsidiary B",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.SUBSIDIARY,
    )
    part_x = create_participation(
        person=create_person(full_name="Investor X"),
        kind=Participation.Kind.MONEY_ONLY,
        started_on=date(2026, 1, 1),
    )
    part_y = create_participation(
        person=create_person(full_name="Investor Y"),
        kind=Participation.Kind.EFFORT_AND_MONEY,
        started_on=date(2026, 1, 1),
    )
    return {
        "parent": parent,
        "sub_a": sub_a,
        "sub_b": sub_b,
        "part_x": part_x,
        "part_y": part_y,
    }


@pytest.mark.django_db
class TestCapitalBalanceAndOperations:
    """Test capital balance invariant (T16, T17), Example 9.1, and capital services."""

    def test_t16_example_9_1_profit_reinvest_then_reallocation(
        self,
        group_setup: dict[str, object],
    ) -> None:
        """T16 (Example 9.1): Pool 1,000,000 (A=600k, B=400k), X reinvests 10k in A then to B."""
        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        sub_b: Company = group_setup["sub_b"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]
        part_y: Participation = group_setup["part_y"]  # type: ignore[assignment]

        opening_balance(
            effective_on=date(2026, 1, 1),
            capital_lines=[
                (part_x, Decimal("600000.00")),
                (part_y, Decimal("400000.00")),
            ],
            allocation_lines=[
                (sub_a, Decimal("600000.00")),
                (sub_b, Decimal("400000.00")),
            ],
            decision_ref="DEC-OPEN-2026",
        )

        assert get_pool_balance() == Decimal("1000000.00")
        assert get_subsidiary_allocation_balance(sub_a) == Decimal("600000.00")
        assert get_subsidiary_allocation_balance(sub_b) == Decimal("400000.00")

        record_profit_reinvest(
            participation=part_x,
            amount=Decimal("10000.00"),
            source_subsidiary=sub_a,
            effective_on=date(2027, 1, 1),
            decision_ref="DEC-REINV-1",
        )

        assert get_pool_balance() == Decimal("1010000.00")
        assert get_subsidiary_allocation_balance(sub_a) == Decimal("610000.00")
        assert get_subsidiary_allocation_balance(sub_b) == Decimal("400000.00")
        assert get_participant_balance(part_x) == Decimal("610000.00")

        op_realloc = reallocate(
            from_subsidiary=sub_a,
            to_subsidiary=sub_b,
            amount=Decimal("10000.00"),
            effective_on=date(2027, 1, 1),
            decision_ref="DEC-REALLOC-1",
        )
        assert op_realloc.capital_movements.count() == 0
        assert op_realloc.allocation_movements.count() in (2, 4)

        assert get_pool_balance() == Decimal("1010000.00")
        assert get_subsidiary_allocation_balance(sub_a) == Decimal("600000.00")
        assert get_subsidiary_allocation_balance(sub_b) == Decimal("410000.00")
        assert (
            get_subsidiary_allocation_balance(sub_a) + get_subsidiary_allocation_balance(sub_b)
            == get_pool_balance()
        )

        out = StringIO()
        call_command("check_capital_balance", stdout=out)
        assert "OK" in out.getvalue()

    def test_t17_example_9_2_unbalanced_operation_rejected_completely(
        self,
        group_setup: dict[str, object],
    ) -> None:
        """T17 (Example 9.2): Adding 50,000 to parent stays in unallocated pool; allocating > 50,000 is rejected."""
        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]

        with pytest.raises(CapitalBalanceViolationError):
            add_capital(
                participation=part_x,
                amount=Decimal("50000.00"),
                effective_on=date(2026, 3, 1),
                allocations=[(sub_a, Decimal("60000.00"))],
                decision_ref="DEC-FAIL-1",
            )

        assert CapitalOperation.objects.count() == 0
        assert CapitalMovement.objects.count() == 0
        assert AllocationMovement.objects.count() == 0

    def test_t01_and_t02_time_weighting_via_capital_services(
        self,
        group_setup: dict[str, object],
    ) -> None:
        """T01 & T02 through DB services: A deposits 100 Jan 1, B deposits 100 Jul 1."""
        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]
        part_y: Participation = group_setup["part_y"]  # type: ignore[assignment]

        add_capital(
            participation=part_x,
            amount=Decimal("100.00"),
            effective_on=date(2026, 1, 1),
            allocations=[(sub_a, Decimal("100.00"))],
            decision_ref="DEC-X-100",
        )
        add_capital(
            participation=part_y,
            amount=Decimal("100.00"),
            effective_on=date(2026, 7, 1),
            allocations=[(sub_a, Decimal("100.00"))],
            decision_ref="DEC-Y-100",
        )

        weights = get_pool_weights_for_year(
            year_start=date(2026, 1, 1),
            year_end=date(2026, 12, 31),
        )
        assert weights.weighted_amounts[part_x.pk] == Decimal("36500.00")
        assert weights.weighted_amounts[part_y.pk] == Decimal("18400.00")
        assert weights.display_ratios[part_x.pk] == Decimal("0.66484517")
        assert weights.display_ratios[part_y.pk] == Decimal("0.33515483")

    def test_withdrawal_reduces_chosen_subsidiary_and_excludes_withdrawal_day(
        self,
        group_setup: dict[str, object],
    ) -> None:
        """T02: 100 deposited Jan 1 and withdrawn Mar 1 reduces chosen subsidiary (59 days)."""
        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]

        add_capital(
            participation=part_x,
            amount=Decimal("100.00"),
            effective_on=date(2026, 1, 1),
            allocations=[(sub_a, Decimal("100.00"))],
            decision_ref="DEC-DEP",
        )
        withdraw_capital(
            participation=part_x,
            amount=Decimal("100.00"),
            from_subsidiary=sub_a,
            effective_on=date(2026, 3, 1),
            decision_ref="DEC-WTH",
        )

        assert get_pool_balance() == Decimal("0.00")
        assert get_subsidiary_allocation_balance(sub_a) == Decimal("0.00")

        weights = get_pool_weights_for_year(
            year_start=date(2026, 1, 1),
            year_end=date(2026, 12, 31),
        )
        assert weights.weighted_amounts[part_x.pk] == Decimal("5900.00")

    def test_example_1_3_effective_on_preceding_entered_at_weighted_from_effective_on(
        self,
        group_setup: dict[str, object],
    ) -> None:
        """Example 1.3: Profit reinvested on Mar 15, 2027 with effective_on Jan 1, 2027."""
        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]

        entered_time = timezone.make_aware(datetime(2027, 3, 15, 10, 30, 0))
        op = record_profit_reinvest(
            participation=part_x,
            amount=Decimal("10000.00"),
            source_subsidiary=sub_a,
            effective_on=date(2027, 1, 1),
            decision_ref="DEC-REINV-2027",
            entered_at=entered_time,
        )
        assert op.effective_on == date(2027, 1, 1)
        assert op.entered_at == entered_time

        weights = get_pool_weights_for_year(
            year_start=date(2027, 1, 1),
            year_end=date(2027, 12, 31),
        )
        assert weights.weighted_amounts[part_x.pk] == Decimal("3650000.00")

    def test_loss_reduction_preserves_capital_balance(
        self,
        group_setup: dict[str, object],
    ) -> None:
        """Example 4.1: Loss -50,000 reduces investors (-30k, -20k) and subsidiary (-50k)."""
        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]
        part_y: Participation = group_setup["part_y"]  # type: ignore[assignment]

        opening_balance(
            effective_on=date(2026, 1, 1),
            capital_lines=[
                (part_x, Decimal("600000.00")),
                (part_y, Decimal("400000.00")),
            ],
            allocation_lines=[(sub_a, Decimal("1000000.00"))],
            decision_ref="DEC-OPEN",
        )

        record_loss_reduction(
            subsidiary=sub_a,
            effective_on=date(2027, 1, 1),
            investor_reductions=[
                (part_x, Decimal("30000.00")),
                (part_y, Decimal("20000.00")),
            ],
            total_loss=Decimal("50000.00"),
            decision_ref="DEC-LOSS-2026",
        )

        assert get_pool_balance(as_of=date(2026, 12, 31)) == Decimal("1000000.00")
        assert get_pool_balance(as_of=date(2027, 1, 1)) == Decimal("950000.00")
        assert get_subsidiary_allocation_balance(sub_a, as_of=date(2027, 1, 1)) == Decimal(
            "950000.00"
        )
        assert get_participant_balance(part_x, as_of=date(2027, 1, 1)) == Decimal("570000.00")
        assert get_participant_balance(part_y, as_of=date(2027, 1, 1)) == Decimal("380000.00")

    def test_movements_are_append_only_and_cannot_be_created_outside_services(
        self,
        group_setup: dict[str, object],
    ) -> None:
        """Direct creation outside services is blocked, and UPDATE/DELETE fail in ORM and SQL."""
        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]

        op = add_capital(
            participation=part_x,
            amount=Decimal("1000.00"),
            effective_on=date(2026, 1, 1),
            allocations=[(sub_a, Decimal("1000.00"))],
            decision_ref="DEC-1000",
        )
        cm = op.capital_movements.first()
        am = op.allocation_movements.first()
        assert cm is not None and am is not None

        with pytest.raises(CapitalValidationError):
            CapitalMovement.objects.create(
                operation=op,
                participation=part_x,
                amount=Decimal("500.00"),
                effective_on=date(2026, 1, 1),
            )

        with pytest.raises(CapitalValidationError):
            AllocationMovement.objects.create(
                operation=op,
                subsidiary=sub_a,
                amount=Decimal("500.00"),
                effective_on=date(2026, 1, 1),
            )

        cm.amount = Decimal("2000.00")
        with pytest.raises(AppendOnlyViolationError):
            cm.save()
        with pytest.raises(AppendOnlyViolationError):
            cm.delete()

        with pytest.raises(DatabaseError, match="append-only"):
            with transaction.atomic(), connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE capital_capital_movement SET amount = 9999 WHERE id = %s;",
                    [cm.pk],
                )

        with pytest.raises(DatabaseError, match="append-only"):
            with transaction.atomic(), connection.cursor() as cursor:
                cursor.execute(
                    "DELETE FROM capital_allocation_movement WHERE id = %s;",
                    [am.pk],
                )

    def test_capital_api_time_weight_display_across_fiscal_years(
        self,
        group_setup: dict[str, object],
        client,
    ) -> None:
        """GET /api/capital/?fiscal_year=<Y> returns unified days and weight (2025=50.41%, 2026=100%, 2024=0%)."""
        from django.contrib.auth import get_user_model

        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]

        user_model = get_user_model()
        admin = user_model.objects.create_superuser(
            username="admin_tw_test",
            password="testpassword123",
        )
        client.force_login(admin)

        add_capital(
            participation=part_x,
            amount=Decimal("100000.00"),
            effective_on=date(2025, 7, 1),
            allocations=[(sub_a, Decimal("100000.00"))],
            decision_ref="DEC-TW-2025",
        )

        # In 2025 (year n): 184 days / 365 = 50.41%
        res_2025 = client.get("/api/capital/?fiscal_year=2025")
        assert res_2025.status_code == 200
        mov_2025 = res_2025.json()["movements"][0]
        assert mov_2025["days_active"] == 184
        assert mov_2025["weight_percent"] == "50.41"

        # In 2026 (year n+1): prior-year movement gets full 365 days = 100.00%
        res_2026 = client.get("/api/capital/?fiscal_year=2026")
        assert res_2026.status_code == 200
        mov_2026 = res_2026.json()["movements"][0]
        assert mov_2026["days_active"] == 365
        assert mov_2026["weight_percent"] == "100.00"

        # In 2024 (year n-1, before effective_on): future movement relative to 2024 gets 0 days = 0.00%
        res_2024 = client.get("/api/capital/?fiscal_year=2024")
        assert res_2024.status_code == 200
        mov_2024 = res_2024.json()["movements"][0]
        assert mov_2024["days_active"] == 0
        assert mov_2024["weight_percent"] == "0.00"

    def test_parent_pool_deposit_deferred_allocation_weights_and_zakat_exclusion(
        self,
        group_setup: dict[str, object],
    ) -> None:
        """
        Verify Stage 2 Parent Pool rules:
        - Deposit into parent pool without immediate allocation stays in unallocated balance.
        - Unallocated balance has 0 weight in subsidiary profit/loss distribution.
        - Deferred allocation starts time-weighting from the allocation date, not the deposit date.
        - Cannot allocate before deposit date, nor more than available unallocated balance.
        - Investor can withdraw from unallocated balance before allocating, or from a subsidiary after allocating.
        - Unallocated balance is excluded from Zakat own_funds.
        """
        from django.contrib.auth import get_user_model
        from apps.budgets.services import (
            approve_budget,
            create_budget,
            submit_budget,
            update_manual_budget_line,
        )
        from apps.companies.services import rebalance_effort_assignments, set_company_split
        from apps.core.services import create_fiscal_year, set_rule
        from apps.distributions.services import (
            approve_distribution,
            prepare_distribution,
            review_distribution,
        )
        from apps.zakat.services import compute_fiscal_year_zakat

        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        sub_b: Company = group_setup["sub_b"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]
        part_y: Participation = group_setup["part_y"]  # type: ignore[assignment]

        # 1. X deposits 300,000 into parent pool on 2026-01-01 without allocating
        op_dep = add_capital(
            participation=part_x,
            amount=Decimal("300000.00"),
            effective_on=date(2026, 1, 1),
            allocations=[],
            decision_ref="DEC-PARENT-DEP-300K",
        )
        cm_dep = op_dep.capital_movements.first()
        assert cm_dep is not None
        assert get_pool_balance() == Decimal("300000.00")
        assert get_total_allocated_balance() == Decimal("0.00")
        assert get_total_unallocated_balance() == Decimal("300000.00")
        assert get_participant_balance(part_x) == Decimal("300000.00")
        assert get_participant_allocated_balance(part_x) == Decimal("0.00")
        assert get_participant_unallocated_balance(part_x) == Decimal("300000.00")

        # Unallocated balance has 0 weight
        w_unalloc = get_pool_weights_for_year(
            year_start=date(2026, 1, 1),
            year_end=date(2026, 12, 31),
        )
        assert w_unalloc.total_weighted == Decimal("0.00")

        # Cannot allocate with a date before the deposit date (2025-12-15 < 2026-01-01)
        with pytest.raises(CapitalValidationError, match="لا يجوز أن يسبق تاريخ الإيداع"):
            allocate_capital(
                participation=part_x,
                allocations=[(sub_a, Decimal("100000.00"))],
                effective_on=date(2025, 12, 15),
                decision_ref="DEC-EARLY-FAIL",
                source_capital_movement=cm_dep,
            )

        # Cannot allocate more than unallocated balance (350,000 > 300,000)
        with pytest.raises(CapitalValidationError, match="يتجاوز الرصيد غير المخصص"):
            allocate_capital(
                participation=part_x,
                allocations=[(sub_a, Decimal("350000.00"))],
                effective_on=date(2026, 2, 1),
                decision_ref="DEC-OVER-FAIL",
                source_capital_movement=cm_dep,
            )

        # 2. Allocate 100,000 to Sub A on 2026-07-01 (184 days in 2026) and 100,000 to Sub B on 2026-10-01 (92 days in 2026)
        allocate_capital(
            participation=part_x,
            allocations=[(sub_a, Decimal("100000.00"))],
            effective_on=date(2026, 7, 1),
            decision_ref="DEC-ALLOC-A-100K",
            source_capital_movement=cm_dep,
        )
        allocate_capital(
            participation=part_x,
            allocations=[(sub_b, Decimal("100000.00"))],
            effective_on=date(2026, 10, 1),
            decision_ref="DEC-ALLOC-B-100K",
            source_capital_movement=cm_dep,
        )

        # Remaining unallocated is 100,000
        assert get_participant_allocated_balance(part_x) == Decimal("200000.00")
        assert get_participant_unallocated_balance(part_x) == Decimal("100000.00")

        # Time-weight starts from allocation date: 100,000 * 184 + 100,000 * 92 = 27,600,000.00 (not 365 days)
        w_after_alloc = get_pool_weights_for_year(
            year_start=date(2026, 1, 1),
            year_end=date(2026, 12, 31),
        )
        assert w_after_alloc.weighted_amounts[part_x.pk] == Decimal("27600000.00")

        # 3. Withdraw 40,000 from unallocated pool on 2026-11-01 -> unallocated becomes 60,000, weighted capital unchanged
        withdraw_capital(
            participation=part_x,
            amount=Decimal("40000.00"),
            from_subsidiary=None,
            effective_on=date(2026, 11, 1),
            decision_ref="DEC-WTH-UNALLOC-40K",
        )
        assert get_participant_balance(part_x) == Decimal("260000.00")
        assert get_participant_allocated_balance(part_x) == Decimal("200000.00")
        assert get_participant_unallocated_balance(part_x) == Decimal("60000.00")
        w_after_unalloc_wth = get_pool_weights_for_year(
            year_start=date(2026, 1, 1),
            year_end=date(2026, 12, 31),
        )
        assert w_after_unalloc_wth.weighted_amounts[part_x.pk] == Decimal("27600000.00")

        # 4. Zakat excludes the 60,000 unallocated balance (only counts 200,000 allocated capital)
        admin = get_user_model().objects.create_superuser("admin_z_unalloc", "pass12345")
        partner = get_user_model().objects.create_user("partner_z_unalloc", "pass12345")
        for k in ("grant_rate_staff", "grant_rate_charity", "grant_rate_sadaqa"):
            set_rule(key=k, value="0.00", effective_from=date(2025, 1, 1), created_by=admin)
        set_rule(key="nisab", value="100000.00", effective_from=date(2026, 1, 1), created_by=admin)
        fy_2026 = create_fiscal_year(year=2026, created_by=admin)

        for sub in (sub_a, sub_b):
            set_company_split(
                subsidiary=sub,
                effort_share=Decimal("0.50"),
                money_share=Decimal("0.50"),
                effective_from=date(2026, 1, 1),
                decision_ref="DEC-S",
                actor=admin,
            )
            rebalance_effort_assignments(
                subsidiary=sub,
                effective_from=date(2026, 1, 1),
                assignments=[(part_y, Decimal("1.00"))],
                decision_ref="DEC-E",
                actor=admin,
            )
            b = create_budget(subsidiary=sub, fiscal_year=fy_2026, actor=partner)
            update_manual_budget_line(
                budget=b,
                item_code="bank_current",
                new_amount=Decimal("100000.00"),
                actor=partner,
            )
            submit_budget(budget=b, actor=partner)
            approve_budget(budget=b, actor=admin)
            dist = prepare_distribution(
                company_result=b.company_result,
                idempotency_key=f"DIST-{sub.pk}",
                actor=admin,
            )
            review_distribution(distribution=dist, actor=admin)
            approve_distribution(distribution=dist, actor=admin)

        z_calcs = compute_fiscal_year_zakat(fiscal_year=fy_2026, actor=admin)
        z_x = next(c for c in z_calcs if c.person_id == part_x.person_id)
        # own_funds must equal allocated capital (200,000.00) + 0 result_share, NOT 260,000.00
        assert z_x.own_funds == Decimal("200000.00")

        out = StringIO()
        call_command("check_capital_balance", stdout=out)
        assert "OK" in out.getvalue()

    def test_chronological_balance_validation_and_strict_approved_year_blocking(
        self,
        group_setup: dict[str, object],
    ) -> None:
        """
        Verify:
        1. Backdated allocation/withdrawal that would cause negative balance on a later date is rejected.
        2. Any movement inside an approved fiscal year is strictly blocked even if a corrective budget exists.
        """
        from django.contrib.auth import get_user_model
        from apps.budgets.models import Budget
        from apps.budgets.services import (
            approve_budget,
            create_budget,
            submit_budget,
            update_manual_budget_line,
        )
        from apps.core.services import create_fiscal_year, set_rule

        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        sub_b: Company = group_setup["sub_b"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]

        # Deposit 100,000 on 2026-06-01
        add_capital(
            participation=part_x,
            amount=Decimal("100000.00"),
            effective_on=date(2026, 6, 1),
            allocations=[],
            decision_ref="DEC-DEP-JUNE",
        )
        # Try to allocate 50,000 on 2026-03-01 (before deposit on 2026-06-01, when unallocated was 0) -> rejected
        with pytest.raises(CapitalValidationError, match="يتجاوز الرصيد غير المخصص"):
            allocate_capital(
                participation=part_x,
                allocations=[(sub_a, Decimal("50000.00"))],
                effective_on=date(2026, 3, 1),
                decision_ref="DEC-ALLOC-MARCH-FAIL",
            )

        # Allocate 80,000 on 2026-08-01 -> unallocated is 100k on June 1, and 20k from Aug 1 onward
        allocate_capital(
            participation=part_x,
            allocations=[(sub_a, Decimal("80000.00"))],
            effective_on=date(2026, 8, 1),
            decision_ref="DEC-ALLOC-AUG-80K",
        )
        # Try to allocate or withdraw 50,000 on 2026-07-01 (available on July 1 is 100k,
        # but on Aug 1 it would become 100k - 50k - 80k = -30k < 0) -> rejected!
        with pytest.raises(CapitalValidationError, match="يجعل الرصيد غير المخصص للمستثمر سالباً في تاريخ لاحق"):
            allocate_capital(
                participation=part_x,
                allocations=[(sub_b, Decimal("50000.00"))],
                effective_on=date(2026, 7, 1),
                decision_ref="DEC-BACKDATE-FAIL",
            )
        with pytest.raises(CapitalValidationError, match="يجعل الرصيد غير المخصص للمستثمر سالباً في تاريخ لاحق"):
            withdraw_capital(
                participation=part_x,
                amount=Decimal("50000.00"),
                from_subsidiary=None,
                effective_on=date(2026, 7, 1),
                decision_ref="DEC-WTH-BACKDATE-FAIL",
            )

        # Approve a budget for 2026, and even open a corrective draft budget for 2026:
        # any capital movement inside 2026 must still be strictly blocked!
        admin = get_user_model().objects.create_superuser("admin_lock", "pass12345")
        partner = get_user_model().objects.create_user("partner_lock", "pass12345")
        for k in ("grant_rate_staff", "grant_rate_charity", "grant_rate_sadaqa"):
            set_rule(key=k, value="0.00", effective_from=date(2025, 1, 1), created_by=admin)
        fy_2026 = create_fiscal_year(year=2026, created_by=admin)

        b_orig = create_budget(subsidiary=sub_a, fiscal_year=fy_2026, actor=partner)
        update_manual_budget_line(
            budget=b_orig,
            item_code="bank_current",
            new_amount=Decimal("80000.00"),
            actor=partner,
        )
        submit_budget(budget=b_orig, actor=partner)
        approve_budget(budget=b_orig, actor=admin)

        # Create a corrective draft budget for 2026
        create_budget(
            subsidiary=sub_a,
            fiscal_year=fy_2026,
            kind=Budget.Kind.CORRECTION,
            supersedes=b_orig,
            correction_reason="نسخة تصحيحية للاختبار",
            actor=admin,
        )

        # Even with a corrective budget, any deposit, allocation, withdrawal, or reallocation in 2026 is blocked
        with pytest.raises(CapitalValidationError, match="يقع داخل السنة التجارية المعتمدة"):
            add_capital(
                participation=part_x,
                amount=Decimal("10000.00"),
                effective_on=date(2026, 9, 1),
                allocations=[],
                decision_ref="DEC-LOCKED-ADD",
            )
        with pytest.raises(CapitalValidationError, match="يقع داخل السنة التجارية المعتمدة"):
            allocate_capital(
                participation=part_x,
                allocations=[(sub_a, Decimal("10000.00"))],
                effective_on=date(2026, 9, 1),
                decision_ref="DEC-LOCKED-ALLOC",
            )
        with pytest.raises(CapitalValidationError, match="يقع داخل السنة التجارية المعتمدة"):
            withdraw_capital(
                participation=part_x,
                amount=Decimal("10000.00"),
                from_subsidiary=None,
                effective_on=date(2026, 9, 1),
                decision_ref="DEC-LOCKED-WTH",
            )

    def test_loss_reduction_internal_pool_offset_three_investors_three_subsidiaries(
        self,
    ) -> None:
        """
        Test Internal Pool Offset (`المقاصة الداخلية`) with 3 investors and 3 subsidiaries:
        - Investor 1: 600,000 allocated entirely to Sub 1 (0 in Sub 2, 0 in Sub 3)
        - Investor 2: 300,000 allocated entirely to Sub 2 (0 in Sub 1, 0 in Sub 3)
        - Investor 3: 100,000 allocated entirely to Sub 3 (0 in Sub 1, 0 in Sub 2)
        Total Pool = 1,000,000 (60% / 30% / 10%).
        - Sub 3 suffers a loss of -100,000:
          - Investor 1's pooled loss share = -60,000
          - Investor 2's pooled loss share = -30,000
          - Investor 3's pooled loss share = -10,000
        - Without internal offset, Investor 1 and Investor 2 would become -60k and -30k in Sub 3!
        - With internal offset:
          - Sub 3's capital drops from 100,000 to 0.00 (no negative balance).
          - Investor 3 loses 10,000 directly in Sub 3, and gives up 90,000 in Sub 3 in exchange for
            +60,000 in Sub 1 (from Investor 1) and +30,000 in Sub 2 (from Investor 2).
          - Every investor's total capital and every subsidiary's total capital matches to the cent,
            and zero negative balances exist anywhere.
        - Also verify that if a subsidiary's loss exceeds its allocated capital (e.g. -120,000 > 100,000),
          the operation is stopped with a clear error message.
        """
        create_company(
            name="GROUP KDS Holding",
            founded_on=date(2025, 1, 1),
            company_type=Company.CompanyType.PARENT,
        )
        sub_1 = create_company(
            name="فرعية 1",
            founded_on=date(2025, 1, 1),
            company_type=Company.CompanyType.SUBSIDIARY,
        )
        sub_2 = create_company(
            name="فرعية 2",
            founded_on=date(2025, 1, 1),
            company_type=Company.CompanyType.SUBSIDIARY,
        )
        sub_3 = create_company(
            name="فرعية 3",
            founded_on=date(2025, 1, 1),
            company_type=Company.CompanyType.SUBSIDIARY,
        )

        inv_1 = create_participation(
            person=create_person(full_name="المستثمر الأول"),
            kind=Participation.Kind.MONEY_ONLY,
            started_on=date(2026, 1, 1),
        )
        inv_2 = create_participation(
            person=create_person(full_name="المستثمر الثاني"),
            kind=Participation.Kind.MONEY_ONLY,
            started_on=date(2026, 1, 1),
        )
        inv_3 = create_participation(
            person=create_person(full_name="المستثمر الثالث"),
            kind=Participation.Kind.MONEY_ONLY,
            started_on=date(2026, 1, 1),
        )

        add_capital(
            participation=inv_1,
            amount=Decimal("600000.00"),
            effective_on=date(2026, 1, 1),
            allocations=[(sub_1, Decimal("600000.00"))],
            decision_ref="DEC-I1",
        )
        add_capital(
            participation=inv_2,
            amount=Decimal("300000.00"),
            effective_on=date(2026, 1, 1),
            allocations=[(sub_2, Decimal("300000.00"))],
            decision_ref="DEC-I2",
        )
        add_capital(
            participation=inv_3,
            amount=Decimal("100000.00"),
            effective_on=date(2026, 1, 1),
            allocations=[(sub_3, Decimal("100000.00"))],
            decision_ref="DEC-I3",
        )

        # Case A: Loss (-120,000) exceeds Sub 3's capital (100,000) -> Stopped with clear error!
        with pytest.raises(CapitalValidationError, match="تتجاوز إجمالي رأس مالها المخصص"):
            record_loss_reduction(
                subsidiary=sub_3,
                effective_on=date(2027, 1, 1),
                investor_reductions=[
                    (inv_1, Decimal("72000.00")),
                    (inv_2, Decimal("36000.00")),
                    (inv_3, Decimal("12000.00")),
                ],
                total_loss=Decimal("120000.00"),
                decision_ref="DEC-LOSS-EXCEED-FAIL",
            )

        # Case B: Loss (-100,000) on Sub 3 -> settled via Internal Pool Offset
        record_loss_reduction(
            subsidiary=sub_3,
            effective_on=date(2027, 1, 1),
            investor_reductions=[
                (inv_1, Decimal("60000.00")),
                (inv_2, Decimal("30000.00")),
                (inv_3, Decimal("10000.00")),
            ],
            total_loss=Decimal("100000.00"),
            decision_ref="DEC-LOSS-3X3",
        )

        # Verify total subsidiary capitals after loss
        assert get_subsidiary_allocation_balance(sub_1) == Decimal("600000.00")
        assert get_subsidiary_allocation_balance(sub_2) == Decimal("300000.00")
        assert get_subsidiary_allocation_balance(sub_3) == Decimal("0.00")

        # Verify total investor capitals after loss
        assert get_participant_balance(inv_1) == Decimal("540000.00")
        assert get_participant_balance(inv_2) == Decimal("270000.00")
        assert get_participant_balance(inv_3) == Decimal("90000.00")

        # Verify per-investor per-subsidiary balances (NO negative balances anywhere!)
        assert get_participant_subsidiary_balance(inv_1, sub_1) == Decimal("540000.00")
        assert get_participant_subsidiary_balance(inv_1, sub_2) == Decimal("0.00")
        assert get_participant_subsidiary_balance(inv_1, sub_3) == Decimal("0.00")

        assert get_participant_subsidiary_balance(inv_2, sub_1) == Decimal("0.00")
        assert get_participant_subsidiary_balance(inv_2, sub_2) == Decimal("270000.00")
        assert get_participant_subsidiary_balance(inv_2, sub_3) == Decimal("0.00")

        assert get_participant_subsidiary_balance(inv_3, sub_1) == Decimal("60000.00")
        assert get_participant_subsidiary_balance(inv_3, sub_2) == Decimal("30000.00")
        assert get_participant_subsidiary_balance(inv_3, sub_3) == Decimal("0.00")

        out = StringIO()
        call_command("check_capital_balance", stdout=out)
        assert "OK" in out.getvalue()
