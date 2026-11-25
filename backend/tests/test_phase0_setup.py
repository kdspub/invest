"""Phase 0 verification tests."""

import pytest
from django.conf import settings
from django.db import connection


def test_settings_configuration() -> None:
    """Verify LANGUAGE_CODE and TIME_ZONE match project specification."""
    assert settings.LANGUAGE_CODE == "ar"
    assert settings.TIME_ZONE == "Africa/Algiers"


@pytest.mark.django_db
def test_database_connection() -> None:
    """Verify PostgreSQL connection works."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1;")
        row = cursor.fetchone()
    assert row == (1,)
