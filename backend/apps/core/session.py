"""C1 — server-side session state bound to the httpOnly refresh-token cookie.

The refresh JWT is never returned in a response body. It is stored in an
httpOnly cookie, and the session row carries its ``jti`` plus the login instant,
so that logout, rotation, the 30 minute idle timeout and the 12 hour cap are
enforced on the server instead of the browser.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from django.conf import settings
from django.utils import timezone

REFRESH_COOKIE_NAME = "kds_refresh"
REFRESH_COOKIE_PATH = "/api/auth/"
LOGIN_AT_KEY = "login_at"
REFRESH_JTI_KEY = "refresh_jti"


def start_session(session: Any, *, refresh_token: Any) -> None:
    """Bind the session to a freshly issued refresh token."""
    session[LOGIN_AT_KEY] = timezone.now().isoformat()
    session[REFRESH_JTI_KEY] = str(refresh_token["jti"])
    session.set_expiry(settings.SESSION_COOKIE_AGE)
    session.save()


def rotate_session(session: Any, *, refresh_token: Any) -> None:
    """Replace the bound refresh token without extending the 12 hour cap."""
    session[REFRESH_JTI_KEY] = str(refresh_token["jti"])
    session.set_expiry(settings.SESSION_COOKIE_AGE)
    session.save()


def session_accepts(session: Any, refresh_token: Any) -> bool:
    """True when the session still owns this refresh token and is under 12 hours."""
    stored_jti = session.get(REFRESH_JTI_KEY)
    if not stored_jti or stored_jti != str(refresh_token["jti"]):
        return False
    login_at = session.get(LOGIN_AT_KEY)
    if not isinstance(login_at, str):
        return False
    try:
        started_at = datetime.fromisoformat(login_at)
    except ValueError:
        return False
    if started_at.tzinfo is None:
        started_at = started_at.replace(tzinfo=timezone.get_current_timezone())
    max_age = timedelta(seconds=settings.SESSION_ABSOLUTE_TIMEOUT_SECONDS)
    return timezone.now() - started_at < max_age


def set_refresh_cookie(response: Any, refresh_token: Any) -> None:
    response.set_cookie(
        REFRESH_COOKIE_NAME,
        str(refresh_token),
        max_age=settings.SESSION_ABSOLUTE_TIMEOUT_SECONDS,
        httponly=True,
        secure=settings.SESSION_COOKIE_SECURE,
        samesite="Lax",
        path=REFRESH_COOKIE_PATH,
    )


def clear_refresh_cookie(response: Any) -> None:
    response.delete_cookie(
        REFRESH_COOKIE_NAME,
        path=REFRESH_COOKIE_PATH,
        samesite="Lax",
    )
