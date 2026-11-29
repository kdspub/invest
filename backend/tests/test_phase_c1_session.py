"""C1 — session: httpOnly refresh cookie, silent refresh, logout, idle and absolute expiry.

The refresh token must never be returned in the response body nor stored in
localStorage by the client; it lives in an httpOnly cookie bound to server-side
session state so that logout and the 12 hour cap can actually revoke it.
"""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.companies.services import create_person
from apps.core.models import AppUser
from apps.core.services import create_app_user

REFRESH_COOKIE = "kds_refresh"
CSRF_COOKIE = "csrftoken"

pytestmark = pytest.mark.django_db


@pytest.fixture()
def admin_credentials() -> dict[str, str]:
    person = create_person(full_name="Session Admin")
    create_app_user(
        username="session_admin",
        password="password123",
        role=AppUser.Role.ADMIN,
        person=person,
    )
    return {"username": "session_admin", "password": "password123"}


def _login(client: APIClient, credentials: dict[str, str]):
    response = client.post("/api/auth/login/", credentials, format="json")
    assert response.status_code == 200
    return response


def _csrf(client: APIClient) -> str:
    return client.cookies[CSRF_COOKIE].value


def _refresh(client: APIClient):
    return client.post(
        "/api/auth/refresh/",
        {},
        format="json",
        HTTP_X_CSRFTOKEN=_csrf(client),
    )


def test_login_sets_httponly_refresh_cookie_and_never_returns_refresh_token(
    admin_credentials: dict[str, str],
) -> None:
    client = APIClient()
    response = _login(client, admin_credentials)

    assert "access" in response.data
    assert "refresh" not in response.data
    assert response.data["user"]["username"] == "session_admin"

    cookie = response.cookies[REFRESH_COOKIE]
    assert cookie["httponly"] is True
    assert cookie["samesite"] == "Lax"
    assert cookie["secure"] is True
    assert cookie["path"] == "/api/auth/"
    assert CSRF_COOKIE in response.cookies


def test_access_token_from_login_authenticates_requests(
    admin_credentials: dict[str, str],
) -> None:
    client = APIClient()
    response = _login(client, admin_credentials)
    access = response.data["access"]

    me = client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Bearer {access}")
    assert me.status_code == 200
    assert me.data["username"] == "session_admin"


def test_refresh_requires_csrf_token(admin_credentials: dict[str, str]) -> None:
    client = APIClient(enforce_csrf_checks=True)
    _login(client, admin_credentials)

    response = client.post("/api/auth/refresh/", {}, format="json")
    assert response.status_code == 403


def test_refresh_returns_new_access_token_and_rotates_the_cookie(
    admin_credentials: dict[str, str],
) -> None:
    client = APIClient(enforce_csrf_checks=True)
    _login(client, admin_credentials)
    previous_cookie = client.cookies[REFRESH_COOKIE].value

    response = _refresh(client)
    assert response.status_code == 200
    assert "access" in response.data
    assert "refresh" not in response.data
    assert response.data["user"]["username"] == "session_admin"
    assert client.cookies[REFRESH_COOKIE].value != previous_cookie

    # The rotated-out token can no longer be used.
    client.cookies[REFRESH_COOKIE] = previous_cookie
    assert _refresh(client).status_code == 401


def test_refresh_without_cookie_is_rejected() -> None:
    client = APIClient()
    client.cookies[CSRF_COOKIE] = "csrf-token"
    response = client.post(
        "/api/auth/refresh/",
        {},
        format="json",
        HTTP_X_CSRFTOKEN="csrf-token",
    )
    assert response.status_code == 401


def test_logout_revokes_the_refresh_token(admin_credentials: dict[str, str]) -> None:
    client = APIClient(enforce_csrf_checks=True)
    _login(client, admin_credentials)
    old_cookie = client.cookies[REFRESH_COOKIE].value

    logout = client.post(
        "/api/auth/logout/",
        {},
        format="json",
        HTTP_X_CSRFTOKEN=_csrf(client),
    )
    assert logout.status_code == 200
    assert logout.cookies[REFRESH_COOKIE]["max-age"] == 0

    client.cookies[REFRESH_COOKIE] = old_cookie
    assert _refresh(client).status_code == 401


def test_refresh_rejected_after_thirty_minutes_idle(
    admin_credentials: dict[str, str],
) -> None:
    client = APIClient(enforce_csrf_checks=True)
    _login(client, admin_credentials)

    session = client.session
    session.set_expiry(timezone.now() - timedelta(seconds=1))
    session.save()

    assert _refresh(client).status_code == 401


def test_refresh_rejected_after_twelve_hours(admin_credentials: dict[str, str]) -> None:
    client = APIClient(enforce_csrf_checks=True)
    _login(client, admin_credentials)

    session = client.session
    session["login_at"] = (timezone.now() - timedelta(hours=13)).isoformat()
    session.save()

    assert _refresh(client).status_code == 401


def test_refresh_is_rejected_for_a_session_from_another_login(
    admin_credentials: dict[str, str],
) -> None:
    first = APIClient(enforce_csrf_checks=True)
    _login(first, admin_credentials)
    stolen_cookie = first.cookies[REFRESH_COOKIE].value

    second = APIClient(enforce_csrf_checks=True)
    _login(second, admin_credentials)
    second.cookies[REFRESH_COOKIE] = stolen_cookie

    assert _refresh(second).status_code == 401
