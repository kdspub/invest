"""Records the last request instant so the idle window is a request window."""

from __future__ import annotations

from typing import Any, Callable

from apps.core.session import session_is_alive, touch_session


class SessionActivityMiddleware:
    """Marks the session as used after every response it belongs to.

    The timestamp is written on the way out, after the view has decided whether
    the request is allowed, so a request can never extend its own window.
    """

    def __init__(self, get_response: Callable[[Any], Any]) -> None:
        self.get_response = get_response

    def __call__(self, request: Any) -> Any:
        session = getattr(request, "session", None)
        # A request that arrives on an already ended session (expired, logged
        # out, or rejected) must not bring it back to life.
        was_alive = session_is_alive(session)
        response = self.get_response(request)
        if was_alive:
            touch_session(session)
        return response
