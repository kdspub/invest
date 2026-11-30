"""Access tokens are bound to the server-side session they were issued for.

A signed access token alone is not enough: if its session was ended by logout,
or the session has been idle for 30 minutes, or the 12 hour cap passed, the
token is rejected even though its own ``exp`` has not been reached yet.
"""

from __future__ import annotations

from typing import Any

from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.core.session import (
    SESSION_CLAIM,
    SESSION_EXPIRED_DETAIL,
    load_session,
    session_is_alive,
)


class SessionBoundJWTAuthentication(JWTAuthentication):
    """Bearer authentication that also requires a live server-side session."""

    def authenticate(self, request: Any) -> Any:
        result = super().authenticate(request)
        if result is None:
            return None
        _user, validated_token = result
        session_key = validated_token.get(SESSION_CLAIM)
        if not isinstance(session_key, str) or not session_key:
            raise AuthenticationFailed(SESSION_EXPIRED_DETAIL, code="session_expired")
        if not session_is_alive(load_session(session_key)):
            raise AuthenticationFailed(SESSION_EXPIRED_DETAIL, code="session_expired")
        return result
