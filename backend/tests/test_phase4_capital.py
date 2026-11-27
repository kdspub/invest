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
    get_participant_balance,
    get_pool_balance,
    get_pool_weights_for_year,
    get_subsidiary_allocation_balance,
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
        assert op_realloc.allocation_movements.count() == 2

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
        """T17 (Example 9.2): Adding 50,000 to parent without matching allocation is rejected."""
        sub_a: Company = group_setup["sub_a"]  # type: ignore[assignment]
        part_x: Participation = group_setup["part_x"]  # type: ignore[assignment]

        with pytest.raises(CapitalBalanceViolationError):
            add_capital(
                participation=part_x,
                amount=Decimal("50000.00"),
                effective_on=date(2026, 3, 1),
                allocations=[],
                decision_ref="DEC-FAIL-1",
            )

        with pytest.raises(CapitalBalanceViolationError):
            add_capital(
                participation=part_x,
                amount=Decimal("50000.00"),
                effective_on=date(2026, 3, 1),
                allocations=[(sub_a, Decimal("40000.00"))],
                decision_ref="DEC-FAIL-2",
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
