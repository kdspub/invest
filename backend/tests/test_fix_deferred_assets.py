"""Deferred note: reject invalid useful life at the API boundary, not only in the UI."""

from datetime import date
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from apps.assets.models import Asset
from apps.companies.models import Company
from apps.companies.services import create_company, create_person
from apps.core.models import AppUser
from apps.core.services import create_app_user

MESSAGE = "مدة اهتلاك الأصل بالسنوات يجب أن تكون عدداً صحيحاً موجباً."


@pytest.fixture()
def asset_api_setup() -> dict[str, object]:
    sub = create_company(
        name="Asset API Sub",
        founded_on=date(2025, 1, 1),
        company_type=Company.CompanyType.SUBSIDIARY,
    )
    admin = create_app_user(
        username="asset_admin",
        password="password123",
        role=AppUser.Role.ADMIN,
        person=create_person(full_name="Asset Admin"),
    )
    return {"sub": sub, "admin": admin}


def post_asset(client: APIClient, sub_id: int, useful_life_years: str):
    return client.post(
        "/api/assets/",
        {
            "subsidiary_id": sub_id,
            "category": "معدات النقل",
            "name": "أصل اختبار",
            "original_value": "500000.00",
            "acquired_on": "2026-01-01",
            "useful_life_years": useful_life_years,
        },
        format="json",
    )


@pytest.mark.django_db
@pytest.mark.parametrize("raw", ["0", "-2", "2.5"])
def test_asset_api_rejects_invalid_useful_life(
    raw: str, asset_api_setup: dict[str, object]
) -> None:
    sub: Company = asset_api_setup["sub"]  # type: ignore[assignment]
    admin: AppUser = asset_api_setup["admin"]  # type: ignore[assignment]
    before = Asset.objects.count()

    client = APIClient()
    client.force_authenticate(user=admin.user)
    response = post_asset(client, sub.pk, raw)

    assert response.status_code == 400
    assert MESSAGE in str(response.data)
    assert Asset.objects.count() == before


@pytest.mark.django_db
def test_asset_api_accepts_positive_integer_useful_life(
    asset_api_setup: dict[str, object],
) -> None:
    sub: Company = asset_api_setup["sub"]  # type: ignore[assignment]
    admin: AppUser = asset_api_setup["admin"]  # type: ignore[assignment]

    client = APIClient()
    client.force_authenticate(user=admin.user)
    response = post_asset(client, sub.pk, "4")

    assert response.status_code == 201
    asset = Asset.objects.get(pk=response.data["id"])
    assert asset.useful_life_years == 4
    assert asset.original_value == Decimal("500000.00")
