"""Deferred note: every allocation-creation path must record a participant."""

from datetime import date
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from apps.capital.exceptions import CapitalValidationError
from apps.capital.models import (
    AllocationMovement,
    CapitalMovement,
    CapitalOperation,
    allow_capital_writes,
)
from apps.capital.services import _execute_capital_operation, opening_balance, reallocate
from apps.companies.models import Company, Participation
from apps.companies.services import create_company, create_participation, create_person
from apps.core.models import AppUser, AuditLog
from apps.core.services import create_app_user

ZERO = Decimal("0.00")
DEC = "DEC-UNTRACKED-REJECT"
MESSAGE = "لا يمكن إنشاء حركة تخصيص دون تحديد مشارك"


@pytest.fixture()
def setup_data() -> dict[str, object]:
    parent = create_company(
        name="Parent",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.PARENT,
    )
    sub_a = create_company(
        name="Sub A",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.SUBSIDIARY,
    )
    sub_b = create_company(
        name="Sub B",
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
        kind=Participation.Kind.MONEY_ONLY,
        started_on=date(2026, 1, 1),
    )
    admin = create_app_user(
        username="admin_fix",
        password="password123",
        role=AppUser.Role.ADMIN,
        person=create_person(full_name="Admin"),
    )
    return {
        "parent": parent,
        "sub_a": sub_a,
        "sub_b": sub_b,
        "part_x": part_x,
        "part_y": part_y,
        "admin": admin,
    }


def seed_legacy_untracked_balance(
    sub_a: Company, part_x: Participation, decision_ref: str
) -> None:
    """Seed a balanced old operation whose allocation has no participant."""
    with allow_capital_writes():
        op = CapitalOperation.objects.create(
            kind=CapitalOperation.Kind.OPENING_BALANCE,
            effective_on=date(2026, 1, 1),
            decision_ref=decision_ref,
        )
        CapitalMovement.objects.create(
            operation=op,
            participation=part_x,
            amount=Decimal("100000.00"),
            effective_on=date(2026, 1, 1),
        )
        AllocationMovement.objects.create(
            operation=op,
            subsidiary=sub_a,
            participation=None,
            amount=Decimal("100000.00"),
            effective_on=date(2026, 1, 1),
        )


def run_case(case: str, decision_ref: str, data: dict[str, object]) -> None:
    sub_a: Company = data["sub_a"]  # type: ignore[assignment]
    sub_b: Company = data["sub_b"]  # type: ignore[assignment]
    part_x: Participation = data["part_x"]  # type: ignore[assignment]
    part_y: Participation = data["part_y"]  # type: ignore[assignment]
    effective_on = date(2026, 6, 1)

    if case == "executor_default":
        _execute_capital_operation(
            kind=CapitalOperation.Kind.ADDITION,
            effective_on=effective_on,
            decision_ref=decision_ref,
            capital_lines=[
                (part_x, Decimal("100000.00"), None),
                (part_y, Decimal("100000.00"), None),
            ],
            allocation_lines=[
                (sub_a, Decimal("100000.00")),
                (sub_b, Decimal("100000.00")),
            ],
        )
    elif case == "opening_explicit_none":
        opening_balance(
            effective_on=effective_on,
            capital_lines=[(part_x, Decimal("100000.00"))],
            allocation_lines=[(sub_a, Decimal("100000.00"), None)],
            decision_ref=decision_ref,
        )
    elif case == "reallocate_fallback":
        seed_legacy_untracked_balance(sub_a, part_x, "DEC-LEGACY-BALANCE")
        reallocate(
            from_subsidiary=sub_a,
            to_subsidiary=sub_b,
            amount=Decimal("100000.00"),
            effective_on=effective_on,
            decision_ref=decision_ref,
        )
    else:
        raise AssertionError(f"unknown case: {case}")


@pytest.mark.django_db
@pytest.mark.parametrize(
    "case",
    ["executor_default", "opening_explicit_none", "reallocate_fallback"],
)
def test_every_allocation_creation_path_rejects_none_participation(
    case: str, setup_data: dict[str, object]
) -> None:
    with pytest.raises(CapitalValidationError, match=MESSAGE):
        run_case(case, DEC, setup_data)

    assert AllocationMovement.objects.filter(operation__decision_ref=DEC).count() == 0
    assert CapitalOperation.objects.filter(decision_ref=DEC).count() == 0
    assert AuditLog.objects.filter(decision_ref=DEC).count() == 0


@pytest.mark.django_db
def test_reallocate_api_rejects_untracked_amount(setup_data: dict[str, object]) -> None:
    sub_a: Company = setup_data["sub_a"]  # type: ignore[assignment]
    sub_b: Company = setup_data["sub_b"]  # type: ignore[assignment]
    admin: AppUser = setup_data["admin"]  # type: ignore[assignment]
    seed_legacy_untracked_balance(
        sub_a, setup_data["part_x"], "DEC-LEGACY-API"  # type: ignore[arg-type]
    )

    client = APIClient()
    client.force_authenticate(user=admin.user)
    response = client.post(
        "/api/capital/reallocate/",
        {
            "from_subsidiary_id": sub_a.pk,
            "to_subsidiary_id": sub_b.pk,
            "amount": "100000.00",
            "decision_ref": "DEC-UNTRACKED-API",
            "effective_on": "2026-06-01",
        },
        format="json",
    )

    assert response.status_code == 400
    assert MESSAGE in str(response.data)
    assert (
        AllocationMovement.objects.filter(
            operation__decision_ref="DEC-UNTRACKED-API"
        ).count()
        == 0
    )
